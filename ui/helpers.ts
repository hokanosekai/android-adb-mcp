import type { LogLevel } from './types.ts';

export type RectLike = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type DevicePoint = {
  x: number;
  y: number;
};

export type ContainedBox = {
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
};

export type ParsedScreenFrame =
  | {
      mode: 'h264';
      isConfig: boolean;
      isKeyframe: boolean;
      ptsUs: bigint;
      payload: Uint8Array;
    }
  | {
      mode: 'png';
      payload: Uint8Array;
    };

const PRIORITY_RANK: Record<LogLevel, number> = {
  V: 0,
  D: 1,
  I: 2,
  W: 3,
  E: 4,
  F: 5,
};

/**
 * Computes the rendered image box inside a container using `object-fit: contain` semantics.
 */
export function computeContainedBox(
  containerWidth: number,
  containerHeight: number,
  contentWidth: number,
  contentHeight: number,
): ContainedBox | null {
  if (
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(containerHeight) ||
    !Number.isFinite(contentWidth) ||
    !Number.isFinite(contentHeight) ||
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    contentWidth <= 0 ||
    contentHeight <= 0
  ) {
    return null;
  }

  const scale = Math.min(containerWidth / contentWidth, containerHeight / contentHeight);
  const width = contentWidth * scale;
  const height = contentHeight * scale;
  const offsetX = (containerWidth - width) / 2;
  const offsetY = (containerHeight - height) / 2;
  return { offsetX, offsetY, width, height };
}

/**
 * Maps a pointer coordinate inside a letterboxed (`object-fit: contain`) canvas element
 * to exact Android device pixel coordinates, returning `null` when the pointer lies in
 * the letterbox margin or dimensions are invalid.
 */
export function canvasPointToDevicePoint(
  clientX: number,
  clientY: number,
  rect: RectLike,
  deviceWidth: number,
  deviceHeight: number,
  options: { clamp?: boolean; renderedWidth?: number; renderedHeight?: number } = {},
): DevicePoint | null {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  if (!Number.isFinite(deviceWidth) || !Number.isFinite(deviceHeight) || deviceWidth <= 0 || deviceHeight <= 0) {
    return null;
  }
  const contentW =
    options.renderedWidth && Number.isFinite(options.renderedWidth) && options.renderedWidth > 0
      ? options.renderedWidth
      : deviceWidth;
  const contentH =
    options.renderedHeight && Number.isFinite(options.renderedHeight) && options.renderedHeight > 0
      ? options.renderedHeight
      : deviceHeight;
  const box = computeContainedBox(rect.width, rect.height, contentW, contentH);
  if (!box) return null;

  const localX = clientX - rect.left - box.offsetX;
  const localY = clientY - rect.top - box.offsetY;

  if (!options.clamp) {
    if (localX < 0 || localY < 0 || localX > box.width || localY > box.height) {
      return null;
    }
  }

  const normX = Math.min(1, Math.max(0, localX / box.width));
  const normY = Math.min(1, Math.max(0, localY / box.height));

  const x = Math.min(deviceWidth - 1, Math.max(0, Math.floor(normX * deviceWidth)));
  const y = Math.min(deviceHeight - 1, Math.max(0, Math.floor(normY * deviceHeight)));
  return { x, y };
}

/**
 * Appends incoming log lines to a bounded ring buffer keeping at most `maxLines` newest entries.
 */
export function appendLogLines(
  buffer: readonly string[],
  incoming: readonly string[],
  maxLines = 1500,
): string[] {
  const cap = Math.max(0, Math.floor(maxLines));
  if (cap === 0) return [];
  if (incoming.length === 0) {
    return buffer.length <= cap ? [...buffer] : buffer.slice(buffer.length - cap);
  }
  if (incoming.length >= cap) {
    return incoming.slice(incoming.length - cap);
  }
  const combined = buffer.concat(incoming);
  return combined.length <= cap ? combined : combined.slice(combined.length - cap);
}

/**
 * Parses the single-letter log priority from an `adb logcat -v threadtime` line.
 */
export function parseLogLinePriority(line: string): LogLevel | null {
  const match = line.match(/^\S+\s+\S+\s+\d+\s+\d+\s+([VDIWEF])\s/);
  return (match?.[1] as LogLevel | undefined) ?? null;
}

/**
 * Compiles a safe case-insensitive search matcher from user query text.
 * Falls back to substring matching when `query` is not a valid RegExp.
 */
export function compileLogQueryMatcher(query: string): {
  matches: (line: string) => boolean;
  isInvalidRegex: boolean;
} {
  const trimmed = query.trim();
  if (!trimmed) {
    return { matches: () => true, isInvalidRegex: false };
  }
  try {
    const regex = new RegExp(trimmed, 'i');
    return { matches: (line: string) => regex.test(line), isInvalidRegex: false };
  } catch {
    const needle = trimmed.toLowerCase();
    return {
      matches: (line: string) => line.toLowerCase().includes(needle),
      isInvalidRegex: true,
    };
  }
}

/**
 * Filters threadtime logcat lines by minimum priority level and optional regex/substring query.
 */
export function filterLogLines(
  lines: readonly string[],
  options: { level?: LogLevel; query?: string } = {},
): string[] {
  const level: LogLevel = options.level && options.level in PRIORITY_RANK ? options.level : 'V';
  const minRank = PRIORITY_RANK[level];
  const matcher = compileLogQueryMatcher(options.query ?? '');

  return lines.filter((line) => {
    if (minRank > 0) {
      const prio = parseLogLinePriority(line);
      if (prio === null || PRIORITY_RANK[prio] < minRank) {
        return false;
      }
    }
    return matcher.matches(line);
  });
}

/**
 * Concatenates a cached H.264 Annex-B config packet (SPS/PPS) with an IDR keyframe payload.
 */
export function concatAnnexBConfigAndFrame(
  configPayload: Uint8Array,
  framePayload: Uint8Array,
): Uint8Array {
  if (configPayload.byteLength === 0) return framePayload;
  if (framePayload.byteLength === 0) return configPayload;
  const out = new Uint8Array(configPayload.byteLength + framePayload.byteLength);
  out.set(configPayload, 0);
  out.set(framePayload, configPayload.byteLength);
  return out;
}

/**
 * Parses a binary WebSocket screen frame (`0x01` H.264 packet or `0x02` PNG bytes).
 */
export function parseBinaryScreenFrame(data: ArrayBuffer | Uint8Array): ParsedScreenFrame | null {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.byteLength < 2) return null;

  const frameType = bytes[0];
  if (frameType === 0x01) {
    if (bytes.byteLength < 10) return null;
    const flags = bytes[1];
    const view = new DataView(bytes.buffer, bytes.byteOffset, 10);
    const ptsUs = view.getBigUint64(2, false);
    return {
      mode: 'h264',
      isConfig: (flags & 0x01) !== 0,
      isKeyframe: (flags & 0x02) !== 0,
      ptsUs,
      payload: bytes.subarray(10),
    };
  }

  if (frameType === 0x02) {
    return {
      mode: 'png',
      payload: bytes.subarray(1),
    };
  }

  return null;
}

/**
 * Extracts parsed JSON from an MCP `CallToolResult` text content block.
 */
export function parseToolResultJson(result: unknown): Record<string, unknown> {
  if (!result || typeof result !== 'object') return {};
  const record = result as {
    structuredContent?: unknown;
    content?: Array<{ type?: string; text?: string }>;
  };
  if (record.structuredContent && typeof record.structuredContent === 'object') {
    return record.structuredContent as Record<string, unknown>;
  }
  const textBlock = Array.isArray(record.content)
    ? record.content.find((item) => item?.type === 'text' && typeof item.text === 'string')
    : undefined;
  if (!textBlock?.text) return {};
  try {
    const parsed = JSON.parse(textBlock.text) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : { text: textBlock.text };
  } catch {
    return { text: textBlock.text };
  }
}

/**
 * Converts a base64 string into a standalone `Uint8Array` backed by an `ArrayBuffer`.
 */
export function decodeBase64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Computes mean absolute RGB channel difference (0..255) between two equal-sized RGBA buffers.
 * Used on tiny 16x28 screen thumbnails to detect physical scrolling or navigation with near-zero cost.
 */
export function computeFrameMeanDiff(a: Uint8ClampedArray | Uint8Array, b: Uint8ClampedArray | Uint8Array): number {
  const len = Math.min(a.length, b.length);
  if (len < 4) return 0;
  let total = 0;
  let channels = 0;
  for (let i = 0; i + 2 < len; i += 4) {
    total += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    channels += 3;
  }
  return channels > 0 ? total / channels : 0;
}
