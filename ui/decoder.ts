import {
  concatAnnexBConfigAndFrame,
  decodeBase64ToBytes,
  parseBinaryScreenFrame,
} from './helpers.ts';
import type { ScreenMetaMessage } from './types.ts';

export type FrameRenderInfo = {
  width: number;
  height: number;
  mode: 'h264' | 'png' | 'polling';
};

export type ScreenDecoderCallbacks = {
  onFrameRendered?: (info: FrameRenderInfo) => void;
  onFallbackRequired?: (reason: string) => void;
  onError?: (message: string) => void;
};

/**
 * Decodes H.264 Annex-B WebSocket frames via WebCodecs `VideoDecoder`, PNG WebSocket
 * frames (`0x02`), and base64 PNG polling frames onto an HTML `<canvas>`.
 */
export class ScreenDecoder {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly callbacks: ScreenDecoderCallbacks;

  private decoder: VideoDecoder | null = null;
  private decoderCodec = '';
  private decoderReady = false;
  private decoderInitId = 0;
  private hasDecodedKeyframe = false;
  private cachedConfigPayload: Uint8Array | null = null;
  private pendingKeyframe: { ptsUs: bigint; payload: Uint8Array } | null = null;
  private fallbackNotified = false;
  private hasRenderedH264Frame = false;
  private firstFrameWatchdog: ReturnType<typeof setTimeout> | null = null;
  private pngRenderSeq = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, callbacks: ScreenDecoderCallbacks = {}) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Failed to acquire 2D canvas context.');
    }
    this.ctx = context;
    this.callbacks = callbacks;
  }

  /**
   * Handles a `screen_meta` JSON control message from the WebSocket server.
   */
  handleMeta(meta: ScreenMetaMessage): void {
    if (this.disposed) return;

    if (meta.width > 0 && meta.height > 0) {
      if (this.canvas.width !== meta.width || this.canvas.height !== meta.height) {
        this.canvas.width = meta.width;
        this.canvas.height = meta.height;
      }
    }

    if (meta.mode === 'png') {
      this.closeVideoDecoder();
      return;
    }

    const codec = meta.codec?.trim() || 'avc1.640028';
    this.fallbackNotified = false;

    if (this.decoder && this.decoderCodec === codec && this.decoder.state === 'configured') {
      return;
    }

    void this.initVideoDecoder(codec);
  }

  /**
   * Handles a raw binary WebSocket frame (`0x01` H.264 or `0x02` PNG).
   */
  handleBinaryFrame(data: ArrayBuffer | Uint8Array): void {
    if (this.disposed) return;
    const parsed = parseBinaryScreenFrame(data);
    if (!parsed) return;

    if (parsed.mode === 'png') {
      void this.renderPngBytes(parsed.payload, 'png');
      return;
    }

    this.handleH264Frame(parsed.isConfig, parsed.isKeyframe, parsed.ptsUs, parsed.payload);
  }

  /**
   * Decodes a base64-encoded PNG frame received from `app_screen_frame` polling fallback.
   */
  async renderBase64Png(base64: string): Promise<void> {
    if (this.disposed || !base64) return;
    const bytes = decodeBase64ToBytes(base64);
    await this.renderPngBytes(bytes, 'polling');
  }

  /**
   * Clears buffered state and closes any active `VideoDecoder` instance.
   */
  reset(): void {
    this.decoderInitId += 1;
    this.closeVideoDecoder();
    this.cachedConfigPayload = null;
    this.pendingKeyframe = null;
    this.hasDecodedKeyframe = false;
    this.fallbackNotified = false;
    this.pngRenderSeq += 1;
  }

  /**
   * Permanently disposes the decoder and clears the canvas reference lifecycle.
   */
  dispose(): void {
    this.disposed = true;
    this.reset();
  }

  private notifyFallback(reason: string): void {
    if (this.disposed || this.fallbackNotified) return;
    this.fallbackNotified = true;
    this.closeVideoDecoder();
    this.callbacks.onFallbackRequired?.(reason);
  }

  private clearFirstFrameWatchdog(): void {
    if (this.firstFrameWatchdog) {
      clearTimeout(this.firstFrameWatchdog);
      this.firstFrameWatchdog = null;
    }
  }

  private armFirstFrameWatchdog(timeoutMs: number, reason: string): void {
    if (this.hasRenderedH264Frame || this.fallbackNotified || this.disposed) return;
    this.clearFirstFrameWatchdog();
    this.firstFrameWatchdog = setTimeout(() => {
      this.firstFrameWatchdog = null;
      if (!this.hasRenderedH264Frame && !this.disposed) {
        this.notifyFallback(reason);
      }
    }, timeoutMs);
  }

  private closeVideoDecoder(): void {
    this.clearFirstFrameWatchdog();
    this.decoderReady = false;
    this.decoderCodec = '';
    this.hasDecodedKeyframe = false;
    this.hasRenderedH264Frame = false;
    this.pendingKeyframe = null;
    const active = this.decoder;
    this.decoder = null;
    if (active) {
      try {
        if (active.state !== 'closed') {
          active.close();
        }
      } catch {
        // Ignore close errors.
      }
    }
  }

  private async initVideoDecoder(codec: string): Promise<void> {
    const initId = (this.decoderInitId += 1);
    this.closeVideoDecoder();

    if (typeof VideoDecoder === 'undefined' || typeof EncodedVideoChunk === 'undefined') {
      this.notifyFallback('WebCodecs VideoDecoder is unavailable in this webview.');
      return;
    }

    try {
      let chosenConfig: VideoDecoderConfig | null = null;
      const candidateConfigs: VideoDecoderConfig[] = [
        { codec, optimizeForLatency: true, hardwareAcceleration: 'no-preference' },
        { codec, optimizeForLatency: true, hardwareAcceleration: 'prefer-software' },
      ];
      for (const candidate of candidateConfigs) {
        const support = await VideoDecoder.isConfigSupported(candidate);
        if (this.disposed || initId !== this.decoderInitId) return;
        if (support.supported) {
          chosenConfig = candidate;
          break;
        }
      }
      if (!chosenConfig) {
        this.notifyFallback(`H.264 codec ${codec} is not supported by WebCodecs.`);
        return;
      }

      const decoder = new VideoDecoder({
        output: (frame) => {
          try {
            if (this.disposed) return;
            this.hasRenderedH264Frame = true;
            this.clearFirstFrameWatchdog();
            const width = frame.displayWidth || frame.codedWidth || this.canvas.width;
            const height = frame.displayHeight || frame.codedHeight || this.canvas.height;
            if (width > 0 && height > 0 && (this.canvas.width !== width || this.canvas.height !== height)) {
              this.canvas.width = width;
              this.canvas.height = height;
            }
            this.ctx.drawImage(frame, 0, 0, this.canvas.width, this.canvas.height);
            this.callbacks.onFrameRendered?.({ width, height, mode: 'h264' });
          } finally {
            frame.close();
          }
        },
        error: (err) => {
          if (this.disposed || initId !== this.decoderInitId) return;
          const message = err instanceof Error ? err.message : String(err);
          this.callbacks.onError?.(`H.264 decoder error: ${message}`);
          this.notifyFallback(`H.264 decoder failed: ${message}`);
        },
      });

      // Annex-B mode: omit `description` so SPS/PPS NAL units are fed inline with keyframes.
      decoder.configure(chosenConfig);

      if (this.disposed || initId !== this.decoderInitId) {
        try {
          decoder.close();
        } catch {
          // Ignore close errors.
        }
        return;
      }

      this.decoder = decoder;
      this.decoderCodec = codec;
      this.decoderReady = true;
      this.hasDecodedKeyframe = false;
      this.hasRenderedH264Frame = false;
      this.armFirstFrameWatchdog(3500, 'H.264 decoder produced no video frame within 3.5s');

      if (this.pendingKeyframe) {
        const queued = this.pendingKeyframe;
        this.pendingKeyframe = null;
        this.submitH264Chunk(true, queued.ptsUs, queued.payload);
      }
    } catch (err) {
      if (this.disposed || initId !== this.decoderInitId) return;
      const message = err instanceof Error ? err.message : String(err);
      this.notifyFallback(`Failed to initialize WebCodecs H.264 decoder: ${message}`);
    }
  }

  private handleH264Frame(
    isConfig: boolean,
    isKeyframe: boolean,
    ptsUs: bigint,
    payload: Uint8Array,
  ): void {
    if (isConfig) {
      const copy = new Uint8Array(payload.byteLength);
      copy.set(payload);
      this.cachedConfigPayload = copy;
      return;
    }

    if (!this.decoderReady || !this.decoder || this.decoder.state !== 'configured') {
      if (isKeyframe) {
        const copy = new Uint8Array(payload.byteLength);
        copy.set(payload);
        this.pendingKeyframe = { ptsUs, payload: copy };
      }
      return;
    }

    this.submitH264Chunk(isKeyframe, ptsUs, payload);
  }

  private submitH264Chunk(isKeyframe: boolean, ptsUs: bigint, payload: Uint8Array): void {
    if (!this.decoder || this.decoder.state !== 'configured') return;

    if (!isKeyframe && !this.hasDecodedKeyframe) {
      // Wait for an IDR keyframe + Annex-B config before feeding delta frames.
      return;
    }

    if (!isKeyframe && this.decoder.decodeQueueSize > 8) {
      // Drop delta frames under decoder backpressure to stay real-time.
      return;
    }

    let chunkData: Uint8Array;
    if (isKeyframe) {
      chunkData = this.cachedConfigPayload
        ? concatAnnexBConfigAndFrame(this.cachedConfigPayload, payload)
        : payload;
      this.hasDecodedKeyframe = true;
    } else {
      chunkData = payload;
    }

    try {
      const bufferCopy = new Uint8Array(chunkData.byteLength);
      bufferCopy.set(chunkData);
      const chunk = new EncodedVideoChunk({
        type: isKeyframe ? 'key' : 'delta',
        timestamp: Number(ptsUs),
        data: bufferCopy,
      });
      this.decoder.decode(chunk);
      if (isKeyframe && !this.hasRenderedH264Frame) {
        this.armFirstFrameWatchdog(2000, 'H.264 decoder did not output a frame after keyframe');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.hasDecodedKeyframe = false;
      this.notifyFallback(`H.264 decode failed: ${message}`);
    }
  }

  private async renderPngBytes(bytes: Uint8Array, mode: 'png' | 'polling'): Promise<void> {
    if (this.disposed || bytes.byteLength === 0) return;
    const seq = (this.pngRenderSeq += 1);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: 'image/png' });

    let bitmap: ImageBitmap | null = null;
    try {
      bitmap = await createImageBitmap(blob);
      if (this.disposed || seq !== this.pngRenderSeq) return;
      if (this.canvas.width !== bitmap.width || this.canvas.height !== bitmap.height) {
        this.canvas.width = bitmap.width;
        this.canvas.height = bitmap.height;
      }
      this.ctx.drawImage(bitmap, 0, 0, this.canvas.width, this.canvas.height);
      this.callbacks.onFrameRendered?.({
        width: bitmap.width,
        height: bitmap.height,
        mode,
      });
    } catch (err) {
      if (!this.disposed) {
        const message = err instanceof Error ? err.message : String(err);
        this.callbacks.onError?.(`PNG frame decode failed: ${message}`);
      }
    } finally {
      if (bitmap) {
        bitmap.close();
      }
    }
  }
}
