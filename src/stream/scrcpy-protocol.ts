export const MAX_SCRCPY_PACKET_BYTES = 16 * 1024 * 1024;
export const SCRCPY_CODEC_H264 = 0x68323634;

export type ScrcpyStreamMeta = {
  deviceName: string;
  codecId: number;
  codecName: string;
  width: number;
  height: number;
};

export type ScrcpyVideoPacket = {
  isConfig: boolean;
  isKeyframe: boolean;
  ptsUs: bigint;
  payload: Uint8Array;
};

export type ScrcpyParseEvent =
  | { type: 'meta'; meta: ScrcpyStreamMeta }
  | { type: 'packet'; packet: ScrcpyVideoPacket };

export type ScrcpyProtocolVersion = 'legacy' | 'v5';

type ParserState = 'dummy' | 'device_name' | 'video_meta' | 'packet_header' | 'packet_payload';

const LEGACY_FLAG_CONFIG = 1n << 63n;
const LEGACY_FLAG_KEYFRAME = 1n << 62n;
const LEGACY_PTS_MASK = (1n << 62n) - 1n;

// scrcpy v5+ sends a 4-byte codecId followed by 12-byte headers where bit 63 indicates a
// resolution packet ([4B flags][4B BE width][4B BE height]), bit 62 = config, bit 61 = keyframe.
const V5_FLAG_SIZE = 1n << 63n;
const V5_FLAG_CONFIG = 1n << 62n;
const V5_FLAG_KEYFRAME = 1n << 61n;
const V5_PTS_MASK = (1n << 61n) - 1n;

const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function decodeNullTrimmedUtf8(bytes: Uint8Array): string {
  const nullIndex = bytes.indexOf(0);
  const slice = nullIndex === -1 ? bytes : bytes.subarray(0, nullIndex);
  return new TextDecoder('utf-8', { fatal: false }).decode(slice).trim();
}

function toUpperHex2(value: number): string {
  return (value & 0xff).toString(16).toUpperCase().padStart(2, '0');
}

/**
 * Stateful streaming binary parser for the scrcpy-server video socket protocol
 * (`tunnel_forward=true` with default device/codec/frame meta enabled).
 */
export class ScrcpyVideoParser {
  private readonly maxPacketBytes: number;
  private readonly protocol: ScrcpyProtocolVersion;
  private state: ParserState = 'dummy';
  private buffer = new Uint8Array(64 * 1024);
  private readOffset = 0;
  private writeOffset = 0;
  private deviceName = '';
  private codecId = 0;
  private codecName = '';
  private currentHeader: {
    isConfig: boolean;
    isKeyframe: boolean;
    ptsUs: bigint;
    packetSize: number;
  } | null = null;

  constructor(options: { maxPacketBytes?: number; protocol?: ScrcpyProtocolVersion } = {}) {
    this.maxPacketBytes = Math.max(1024, options.maxPacketBytes ?? MAX_SCRCPY_PACKET_BYTES);
    this.protocol = options.protocol ?? 'legacy';
  }

  private available(): number {
    return this.writeOffset - this.readOffset;
  }

  private append(chunk: Uint8Array): void {
    if (chunk.byteLength === 0) return;

    const unread = this.available();
    if (this.writeOffset + chunk.byteLength > this.buffer.length) {
      if (unread + chunk.byteLength <= this.buffer.length && this.readOffset > 0) {
        this.buffer.copyWithin(0, this.readOffset, this.writeOffset);
        this.readOffset = 0;
        this.writeOffset = unread;
      } else {
        let nextCapacity = Math.max(this.buffer.length * 2, unread + chunk.byteLength);
        while (nextCapacity < unread + chunk.byteLength) {
          nextCapacity *= 2;
        }
        const nextBuffer = new Uint8Array(nextCapacity);
        if (unread > 0) {
          nextBuffer.set(this.buffer.subarray(this.readOffset, this.writeOffset), 0);
        }
        this.buffer = nextBuffer;
        this.readOffset = 0;
        this.writeOffset = unread;
      }
    }

    this.buffer.set(chunk, this.writeOffset);
    this.writeOffset += chunk.byteLength;
  }

  private maybeCompact(): void {
    if (this.readOffset === this.writeOffset) {
      this.readOffset = 0;
      this.writeOffset = 0;
      return;
    }
    if (this.readOffset >= this.buffer.length / 2) {
      const unread = this.available();
      this.buffer.copyWithin(0, this.readOffset, this.writeOffset);
      this.readOffset = 0;
      this.writeOffset = unread;
    }
  }

  /**
   * Feeds an arbitrary chunk of TCP bytes and returns any completely parsed meta or packet events.
   */
  push(chunk: Uint8Array): ScrcpyParseEvent[] {
    this.append(chunk);
    const events: ScrcpyParseEvent[] = [];

    while (true) {
      if (this.state === 'dummy') {
        if (this.available() < 1) break;
        this.readOffset += 1;
        this.state = 'device_name';
        continue;
      }

      if (this.state === 'device_name') {
        if (this.available() < 64) break;
        const nameBytes = this.buffer.subarray(this.readOffset, this.readOffset + 64);
        this.deviceName = decodeNullTrimmedUtf8(nameBytes);
        this.readOffset += 64;
        this.state = 'video_meta';
        continue;
      }

      if (this.state === 'video_meta') {
        if (this.protocol === 'v5') {
          if (this.available() < 4) break;
          const view = new DataView(this.buffer.buffer, this.buffer.byteOffset + this.readOffset, 4);
          this.codecId = view.getUint32(0, false);
          this.codecName = String.fromCharCode(
            this.buffer[this.readOffset],
            this.buffer[this.readOffset + 1],
            this.buffer[this.readOffset + 2],
            this.buffer[this.readOffset + 3],
          );
          this.readOffset += 4;
          this.state = 'packet_header';
          continue;
        }
        if (this.available() < 12) break;
        const view = new DataView(this.buffer.buffer, this.buffer.byteOffset + this.readOffset, 12);
        const codecId = view.getUint32(0, false);
        const width = view.getUint32(4, false);
        const height = view.getUint32(8, false);
        const codecName = String.fromCharCode(
          this.buffer[this.readOffset],
          this.buffer[this.readOffset + 1],
          this.buffer[this.readOffset + 2],
          this.buffer[this.readOffset + 3],
        );
        this.codecId = codecId;
        this.codecName = codecName;
        this.readOffset += 12;
        this.state = 'packet_header';
        events.push({
          type: 'meta',
          meta: {
            deviceName: this.deviceName,
            codecId,
            codecName,
            width,
            height,
          },
        });
        continue;
      }

      if (this.state === 'packet_header') {
        if (this.available() < 12) break;
        const view = new DataView(this.buffer.buffer, this.buffer.byteOffset + this.readOffset, 12);
        const ptsAndFlags = view.getBigUint64(0, false);

        if (this.protocol === 'v5' && (ptsAndFlags & V5_FLAG_SIZE) !== 0n) {
          const width = view.getUint32(4, false);
          const height = view.getUint32(8, false);
          this.readOffset += 12;
          events.push({
            type: 'meta',
            meta: {
              deviceName: this.deviceName,
              codecId: this.codecId,
              codecName: this.codecName,
              width,
              height,
            },
          });
          continue;
        }

        const packetSize = view.getUint32(8, false);
        if (packetSize > this.maxPacketBytes) {
          throw new Error(
            `Scrcpy packet size ${packetSize} bytes exceeds max limit of ${this.maxPacketBytes} bytes.`,
          );
        }
        this.currentHeader =
          this.protocol === 'v5'
            ? {
                isConfig: (ptsAndFlags & V5_FLAG_CONFIG) !== 0n,
                isKeyframe: (ptsAndFlags & V5_FLAG_KEYFRAME) !== 0n,
                ptsUs: ptsAndFlags & V5_PTS_MASK,
                packetSize,
              }
            : {
                isConfig: (ptsAndFlags & LEGACY_FLAG_CONFIG) !== 0n,
                isKeyframe: (ptsAndFlags & LEGACY_FLAG_KEYFRAME) !== 0n,
                ptsUs: ptsAndFlags & LEGACY_PTS_MASK,
                packetSize,
              };
        this.readOffset += 12;
        this.state = 'packet_payload';
        continue;
      }

      if (this.state === 'packet_payload') {
        const header = this.currentHeader!;
        if (this.available() < header.packetSize) break;
        const payload = new Uint8Array(header.packetSize);
        if (header.packetSize > 0) {
          payload.set(
            this.buffer.subarray(this.readOffset, this.readOffset + header.packetSize),
          );
        }
        this.readOffset += header.packetSize;
        this.currentHeader = null;
        this.state = 'packet_header';
        events.push({
          type: 'packet',
          packet: {
            isConfig: header.isConfig,
            isKeyframe: header.isKeyframe,
            ptsUs: header.ptsUs,
            payload,
          },
        });
      }
    }

    this.maybeCompact();
    return events;
  }
}

/**
 * Extracts a WebCodecs `avc1.PPCCLL` codec string from an H.264 Annex-B buffer containing an SPS NAL unit (type 7).
 * Falls back to `avc1.640028` when no valid SPS is present.
 */
export function extractAvcCodecString(annexB: Uint8Array): string {
  const len = annexB.byteLength;
  let i = 0;

  while (i + 3 < len) {
    let nalStart = -1;
    if (
      i + 4 < len &&
      annexB[i] === 0 &&
      annexB[i + 1] === 0 &&
      annexB[i + 2] === 0 &&
      annexB[i + 3] === 1
    ) {
      nalStart = i + 4;
    } else if (annexB[i] === 0 && annexB[i + 1] === 0 && annexB[i + 2] === 1) {
      nalStart = i + 3;
    }

    if (nalStart !== -1) {
      if (nalStart + 3 < len) {
        const nalType = annexB[nalStart] & 0x1f;
        if (nalType === 7) {
          const profileIdc = toUpperHex2(annexB[nalStart + 1]);
          const constraintFlags = toUpperHex2(annexB[nalStart + 2]);
          const levelIdc = toUpperHex2(annexB[nalStart + 3]);
          return `avc1.${profileIdc}${constraintFlags}${levelIdc}`;
        }
      }
      i = nalStart;
      continue;
    }

    i += 1;
  }

  return 'avc1.640028';
}

/**
 * Encodes an H.264 packet into the binary WebSocket frame wire format:
 * `[0x01][flags][8B BE ptsUs][Annex-B NAL payload]`.
 */
export function encodeH264WsFrame(packet: {
  isConfig: boolean;
  isKeyframe: boolean;
  ptsUs: bigint;
  payload: Uint8Array;
}): Uint8Array {
  const frame = new Uint8Array(10 + packet.payload.byteLength);
  frame[0] = 0x01;
  frame[1] = (packet.isConfig ? 0x01 : 0) | (packet.isKeyframe ? 0x02 : 0);
  const view = new DataView(frame.buffer, frame.byteOffset, 10);
  view.setBigUint64(2, packet.isConfig ? 0n : packet.ptsUs, false);
  frame.set(packet.payload, 10);
  return frame;
}

/**
 * Encodes a PNG screenshot into the binary WebSocket frame wire format:
 * `[0x02][raw PNG bytes]`.
 */
export function encodePngWsFrame(pngBytes: Uint8Array): Uint8Array {
  const frame = new Uint8Array(1 + pngBytes.byteLength);
  frame[0] = 0x02;
  frame.set(pngBytes, 1);
  return frame;
}

/**
 * Parses PNG width and height from the IHDR chunk (bytes 16..24).
 */
export function parsePngDimensions(png: Uint8Array): { width: number; height: number } | null {
  if (png.byteLength < 24) return null;
  for (let i = 0; i < PNG_MAGIC.byteLength; i += 1) {
    if (png[i] !== PNG_MAGIC[i]) return null;
  }
  // IHDR chunk header at offset 12..15 ("IHDR")
  if (png[12] !== 0x49 || png[13] !== 0x48 || png[14] !== 0x44 || png[15] !== 0x52) {
    return null;
  }
  const view = new DataView(png.buffer, png.byteOffset, 24);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}
