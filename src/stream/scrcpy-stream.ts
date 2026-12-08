import { randomBytes } from 'node:crypto';
import { access } from 'node:fs/promises';
import { createConnection } from 'node:net';
import type { ProcessRun } from '../core/adb.ts';
import { createBunProcessRun } from '../runtime/process.ts';
import {
  encodeH264WsFrame,
  encodePngWsFrame,
  extractAvcCodecString,
  parsePngDimensions,
  SCRCPY_CODEC_H264,
  ScrcpyVideoParser,
} from './scrcpy-protocol.ts';

export type ScreenMeta = {
  mode: 'h264' | 'png';
  width: number;
  height: number;
  codec?: string;
};

export type ScreenStreamCallbacks = {
  onMeta: (meta: ScreenMeta) => void;
  onFrame: (frame: Uint8Array, info: { isConfig?: boolean; isKeyframe?: boolean }) => void;
  onError: (message: string) => void;
};

export type ScreenStreamHandle = {
  stop: () => Promise<void>;
};

export type StreamTcpSocket = {
  onData: (cb: (chunk: Uint8Array) => void) => void;
  onClose: (cb: () => void) => void;
  onError: (cb: (err: Error) => void) => void;
  destroy: () => void;
};

export type ConnectTcp = (port: number, host: string) => Promise<StreamTcpSocket>;

export type SpawnChildProcess = {
  kill: (signal?: number | NodeJS.Signals) => void;
  exited: Promise<number>;
  getStderrTail?: () => string;
};

export type SpawnBackground = (argv: string[]) => SpawnChildProcess;

export type ExecRawResult = {
  ok: boolean;
  stdout: Uint8Array;
  stderr?: string;
};

export type ExecRaw = (
  argv: string[],
  options: { timeoutMs: number; signal?: AbortSignal },
) => Promise<ExecRawResult>;

export type ScreenStreamOptions = {
  serial: string;
  maxSize?: number;
  maxFps?: number;
  forcePng?: boolean;
  pngFps?: number;
};

export type ScreenStreamDeps = {
  adbPath?: string;
  scrcpyPath?: string;
  scrcpyServerPath?: string;
  scrcpyVersion?: string;
  processRun?: ProcessRun;
  spawnBackground?: SpawnBackground;
  connectTcp?: ConnectTcp;
  execRaw?: ExecRaw;
  fileExists?: (path: string) => Promise<boolean>;
  sleep?: (ms: number) => Promise<void>;
  connectTimeoutMs?: number;
  retryDelayMs?: number;
  handshakeTimeoutMs?: number;
  pngIntervalMs?: number;
};

const DEFAULT_SCRCPY_SERVER_CANDIDATES = [
  '/usr/share/scrcpy/scrcpy-server',
  '/usr/local/share/scrcpy/scrcpy-server',
  '/opt/homebrew/share/scrcpy/scrcpy-server',
] as const;

const DEVICE_SERVER_PATH = '/data/local/tmp/scrcpy-server-mcp.jar';
const MAX_PNG_CAPTURE_BYTES = 16 * 1024 * 1024;

async function defaultFileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (typeof timer.unref === 'function') timer.unref();
  });
}

function defaultSpawnBackground(argv: string[]): SpawnChildProcess {
  const proc = Bun.spawn(argv, {
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });

  let stderrTail = '';
  const drain = (stream: ReadableStream<Uint8Array> | null, captureTail: boolean) => {
    if (!stream) return;
    const reader = stream.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: false });
    void (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (captureTail && value) {
            stderrTail = (stderrTail + decoder.decode(value, { stream: true })).slice(-1024);
          }
        }
      } catch {
        // Ignore stream cancellation on process termination.
      } finally {
        reader.releaseLock();
      }
    })();
  };

  drain(proc.stdout, false);
  drain(proc.stderr, true);

  return {
    kill: (signal = 'SIGTERM') => {
      try {
        proc.kill(signal);
      } catch {
        // Process already exited.
      }
    },
    exited: proc.exited,
    getStderrTail: () => stderrTail.trim(),
  };
}

function defaultConnectTcp(port: number, host: string): Promise<StreamTcpSocket> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ port, host });
    let settled = false;

    const onConnect = () => {
      if (settled) return;
      settled = true;
      socket.removeListener('error', onEarlyError);
      socket.setNoDelay(true);
      resolve({
        onData(cb) {
          socket.on('data', (chunk: Buffer) => {
            cb(new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength));
          });
        },
        onClose(cb) {
          socket.on('close', cb);
        },
        onError(cb) {
          socket.on('error', cb);
        },
        destroy() {
          if (!socket.destroyed) socket.destroy();
        },
      });
    };

    const onEarlyError = (err: Error) => {
      if (settled) return;
      settled = true;
      socket.removeListener('connect', onConnect);
      if (!socket.destroyed) socket.destroy();
      reject(err);
    };

    socket.once('connect', onConnect);
    socket.once('error', onEarlyError);
  });
}

async function defaultExecRaw(
  argv: string[],
  options: { timeoutMs: number; signal?: AbortSignal },
): Promise<ExecRawResult> {
  const proc = Bun.spawn(argv, {
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const killProc = () => {
    try {
      proc.kill('SIGKILL');
    } catch {
      // Ignore already-exited process.
    }
  };

  if (options.signal?.aborted) {
    killProc();
    return { ok: false, stdout: new Uint8Array(0), stderr: 'aborted' };
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    killProc();
  }, Math.max(100, options.timeoutMs));
  if (typeof timer.unref === 'function') timer.unref();

  options.signal?.addEventListener('abort', killProc, { once: true });

  try {
    const readBytes = async (stream: ReadableStream<Uint8Array> | null, limit: number): Promise<Uint8Array> => {
      if (!stream) return new Uint8Array(0);
      const reader = stream.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.byteLength === 0) continue;
          if (total + value.byteLength > limit) {
            killProc();
            return new Uint8Array(0);
          }
          chunks.push(value);
          total += value.byteLength;
        }
      } catch {
        return new Uint8Array(0);
      } finally {
        reader.releaseLock();
      }
      const out = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return out;
    };

    const [exitCode, stdout, stderrBytes] = await Promise.all([
      proc.exited,
      readBytes(proc.stdout, MAX_PNG_CAPTURE_BYTES),
      readBytes(proc.stderr, 8192),
    ]);

    const stderr = new TextDecoder('utf-8', { fatal: false }).decode(stderrBytes).trim();
    return {
      ok: !timedOut && !options.signal?.aborted && exitCode === 0,
      stdout,
      stderr,
    };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', killProc);
  }
}

/**
 * Discovers the `scrcpy-server` binary path using env override then standard install paths.
 */
export async function discoverScrcpyServer(
  envPath = process.env.SCRCPY_SERVER_PATH,
  fileExists: (path: string) => Promise<boolean> = defaultFileExists,
): Promise<string | null> {
  const candidates: string[] = [];
  if (envPath?.trim()) candidates.push(envPath.trim());
  for (const path of DEFAULT_SCRCPY_SERVER_CANDIDATES) {
    if (!candidates.includes(path)) candidates.push(path);
  }
  for (const candidate of candidates) {
    if (await fileExists(candidate)) return candidate;
  }
  return null;
}

/**
 * Detects the installed host `scrcpy` version string (e.g. `"3.1"`).
 */
export async function detectScrcpyVersion(
  processRun: ProcessRun,
  scrcpyPath = 'scrcpy',
): Promise<string | null> {
  try {
    const out = await processRun([scrcpyPath, '--version'], { timeoutMs: 3000 });
    if ((out.exitCode ?? out.code ?? 1) !== 0) return null;
    const match = /^scrcpy\s+([0-9]+\.[0-9]+(?:\.[0-9]+)?)/m.exec(out.stdout ?? '');
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

function generateScid(): string {
  const value = randomBytes(4).readUInt32BE(0) & 0x7fffffff;
  return value.toString(16).padStart(8, '0');
}

function clampInt(value: number | undefined, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Starts a PNG `adb exec-out screencap -p` loop (~3 fps default, single in-flight capture).
 */
export function startPngScreencapStream(
  options: { serial: string; pngFps?: number },
  callbacks: ScreenStreamCallbacks,
  deps: Pick<ScreenStreamDeps, 'adbPath' | 'execRaw' | 'sleep' | 'pngIntervalMs'> = {},
): ScreenStreamHandle {
  const adbPath = deps.adbPath ?? 'adb';
  const execRaw = deps.execRaw ?? defaultExecRaw;
  const sleep = deps.sleep ?? defaultSleep;
  const fps = clampInt(options.pngFps, 3, 1, 15);
  const targetIntervalMs = deps.pngIntervalMs ?? Math.round(1000 / fps);

  let stopped = false;
  let lastWidth = 0;
  let lastHeight = 0;
  let consecutiveFailures = 0;
  let currentAbort: AbortController | null = null;
  let doneResolve!: () => void;
  const donePromise = new Promise<void>((resolve) => {
    doneResolve = resolve;
  });

  void (async () => {
    try {
      while (!stopped) {
        const startedAt = Date.now();
        const controller = new AbortController();
        currentAbort = controller;

        let result: ExecRawResult;
        try {
          result = await execRaw(
            [adbPath, '-s', options.serial, 'exec-out', 'screencap', '-p'],
            { timeoutMs: 8000, signal: controller.signal },
          );
        } catch (err) {
          result = {
            ok: false,
            stdout: new Uint8Array(0),
            stderr: err instanceof Error ? err.message : String(err),
          };
        } finally {
          if (currentAbort === controller) currentAbort = null;
        }

        if (stopped) break;

        const dims = result.ok ? parsePngDimensions(result.stdout) : null;
        if (dims) {
          consecutiveFailures = 0;
          if (dims.width !== lastWidth || dims.height !== lastHeight) {
            lastWidth = dims.width;
            lastHeight = dims.height;
            callbacks.onMeta({
              mode: 'png',
              width: dims.width,
              height: dims.height,
            });
          }
          if (!stopped) {
            callbacks.onFrame(encodePngWsFrame(result.stdout), { isKeyframe: true });
          }
        } else {
          consecutiveFailures += 1;
          if (consecutiveFailures >= 3) {
            const detail = result.stderr ? `: ${result.stderr}` : '';
            callbacks.onError(`PNG screencap failed on ${options.serial}${detail}`);
            break;
          }
        }

        if (stopped) break;
        const elapsed = Date.now() - startedAt;
        const delayMs = Math.max(10, targetIntervalMs - elapsed);
        await sleep(delayMs);
      }
    } finally {
      stopped = true;
      doneResolve();
    }
  })();

  return {
    async stop() {
      if (stopped) {
        await donePromise;
        return;
      }
      stopped = true;
      currentAbort?.abort();
      await donePromise;
    },
  };
}

/**
 * Starts a live screen stream using `scrcpy-server` H.264 over `adb forward`,
 * automatically falling back to PNG `screencap` if `scrcpy-server` is unavailable or fails before producing video.
 */
export function startScreenStream(
  options: ScreenStreamOptions,
  callbacks: ScreenStreamCallbacks,
  deps: ScreenStreamDeps = {},
): ScreenStreamHandle {
  const adbPath = deps.adbPath ?? 'adb';
  const scrcpyPath = deps.scrcpyPath ?? 'scrcpy';
  const processRun = deps.processRun ?? createBunProcessRun();
  const spawnBackground = deps.spawnBackground ?? defaultSpawnBackground;
  const connectTcp = deps.connectTcp ?? defaultConnectTcp;
  const fileExists = deps.fileExists ?? defaultFileExists;
  const sleep = deps.sleep ?? defaultSleep;

  const maxSize = clampInt(options.maxSize, 720, 240, 4096);
  const maxFps = clampInt(options.maxFps, 30, 1, 120);
  const connectTimeoutMs = deps.connectTimeoutMs ?? 3000;
  const retryDelayMs = deps.retryDelayMs ?? 50;
  const handshakeTimeoutMs = deps.handshakeTimeoutMs ?? 3000;

  let stopped = false;
  let localPort: number | null = null;
  let serverProc: SpawnChildProcess | null = null;
  let activeSocket: StreamTcpSocket | null = null;
  let abortSocketWait: (() => void) | null = null;
  let pngFallbackHandle: ScreenStreamHandle | null = null;
  let cleanupPromise: Promise<void> | null = null;
  let handshakeTimer: ReturnType<typeof setTimeout> | null = null;

  let doneResolve!: () => void;
  const donePromise = new Promise<void>((resolve) => {
    doneResolve = resolve;
  });

  const clearHandshakeTimer = () => {
    if (handshakeTimer) {
      clearTimeout(handshakeTimer);
      handshakeTimer = null;
    }
  };

  const cleanupScrcpyResources = (): Promise<void> => {
    const prev = cleanupPromise ?? Promise.resolve();
    const next = prev
      .catch(() => {})
      .then(async () => {
        clearHandshakeTimer();
        const socket = activeSocket;
        activeSocket = null;
        if (socket) {
          try {
            socket.destroy();
          } catch {
            // Ignore socket destroy errors.
          }
        }

        const proc = serverProc;
        serverProc = null;
        if (proc) {
          try {
            proc.kill('SIGTERM');
          } catch {
            // Ignore kill errors.
          }
        }

        const port = localPort;
        localPort = null;
        if (port !== null) {
          try {
            await processRun([adbPath, '-s', options.serial, 'forward', '--remove', `tcp:${port}`], {
              timeoutMs: 3000,
            });
          } catch {
            // Never throw from forward cleanup.
          }
        }
      });
    cleanupPromise = next;
    return next;
  };

  const startFallback = () => {
    if (stopped || pngFallbackHandle) return;
    pngFallbackHandle = startPngScreencapStream(
      { serial: options.serial, pngFps: options.pngFps },
      callbacks,
      deps,
    );
  };

  void (async () => {
    let fallbackStarted = false;
    try {
      if (options.forcePng) {
        startFallback();
        fallbackStarted = true;
        return;
      }

      const serverPath = await discoverScrcpyServer(
        deps.scrcpyServerPath ?? process.env.SCRCPY_SERVER_PATH,
        fileExists,
      );
      if (stopped) return;

      const version =
        deps.scrcpyVersion?.trim() ||
        (serverPath ? await detectScrcpyVersion(processRun, scrcpyPath) : null);
      if (stopped) return;

      if (!serverPath || !version) {
        startFallback();
        fallbackStarted = true;
        return;
      }

      const pushResult = await processRun(
        [adbPath, '-s', options.serial, 'push', serverPath, DEVICE_SERVER_PATH],
        { timeoutMs: 15_000 },
      );
      if (stopped) return;
      if ((pushResult.exitCode ?? pushResult.code ?? 1) !== 0) {
        startFallback();
        fallbackStarted = true;
        return;
      }

      const scid = generateScid();
      const forwardResult = await processRun(
        [adbPath, '-s', options.serial, 'forward', 'tcp:0', `localabstract:scrcpy_${scid}`],
        { timeoutMs: 5000 },
      );

      const parsedPort = Number.parseInt((forwardResult.stdout ?? '').trim(), 10);
      if (
        (forwardResult.exitCode ?? forwardResult.code ?? 1) === 0 &&
        Number.isFinite(parsedPort) &&
        parsedPort > 0 &&
        parsedPort <= 65535
      ) {
        localPort = parsedPort;
      }
      if (stopped) return;
      if (localPort === null) {
        startFallback();
        fallbackStarted = true;
        return;
      }

      let serverExited = false;
      serverProc = spawnBackground([
        adbPath,
        '-s',
        options.serial,
        'shell',
        `CLASSPATH=${DEVICE_SERVER_PATH}`,
        'app_process',
        '/',
        'com.genymobile.scrcpy.Server',
        version,
        `scid=${scid}`,
        'tunnel_forward=true',
        'audio=false',
        'control=false',
        'video_codec=h264',
        `max_size=${maxSize}`,
        `max_fps=${maxFps}`,
      ]);
      void serverProc.exited.then(
        () => {
          serverExited = true;
        },
        () => {
          serverExited = true;
        },
      );

      let hasEmittedVideo = false;
      const deadline = Date.now() + connectTimeoutMs;

      while (!stopped && !serverExited && Date.now() < deadline) {
        let socket: StreamTcpSocket;
        try {
          socket = await connectTcp(localPort, '127.0.0.1');
        } catch {
          if (stopped || serverExited) break;
          await sleep(retryDelayMs);
          continue;
        }

        if (stopped) {
          socket.destroy();
          return;
        }

        activeSocket = socket;
        const majorVersion = Number.parseInt(version.split('.')[0] ?? '0', 10);
        const parser = new ScrcpyVideoParser({
          protocol: Number.isFinite(majorVersion) && majorVersion >= 5 ? 'v5' : 'legacy',
        });
        let receivedAnyBytes = false;
        let streamWidth = 0;
        let streamHeight = 0;
        let emittedMeta = false;
        let latestCodec = 'avc1.640028';

        const socketOutcome = await new Promise<'retry' | 'fallback' | 'error' | 'stopped'>((resolve) => {
          let settled = false;
          const finish = (outcome: 'retry' | 'fallback' | 'error' | 'stopped') => {
            if (settled) return;
            settled = true;
            abortSocketWait = null;
            clearHandshakeTimer();
            resolve(outcome);
          };
          abortSocketWait = () => finish('stopped');

          handshakeTimer = setTimeout(() => {
            if (!hasEmittedVideo) {
              socket.destroy();
              finish('fallback');
            }
          }, handshakeTimeoutMs);
          if (typeof handshakeTimer.unref === 'function') handshakeTimer.unref();

          socket.onData((chunk) => {
            if (stopped || settled) return;
            if (chunk.byteLength > 0) receivedAnyBytes = true;
            try {
              const events = parser.push(chunk);
              for (const event of events) {
                if (event.type === 'meta') {
                  if (event.meta.codecId !== SCRCPY_CODEC_H264 || event.meta.width <= 0 || event.meta.height <= 0) {
                    socket.destroy();
                    finish(hasEmittedVideo ? 'error' : 'fallback');
                    return;
                  }
                  const sizeChanged = streamWidth !== event.meta.width || streamHeight !== event.meta.height;
                  streamWidth = event.meta.width;
                  streamHeight = event.meta.height;
                  if (emittedMeta && sizeChanged) {
                    callbacks.onMeta({
                      mode: 'h264',
                      width: streamWidth,
                      height: streamHeight,
                      codec: latestCodec,
                    });
                  }
                } else if (event.type === 'packet') {
                  const pkt = event.packet;
                  if (pkt.isConfig) {
                    const nextCodec = extractAvcCodecString(pkt.payload);
                    if (!emittedMeta || nextCodec !== latestCodec) {
                      latestCodec = nextCodec;
                      emittedMeta = true;
                      callbacks.onMeta({
                        mode: 'h264',
                        width: streamWidth,
                        height: streamHeight,
                        codec: latestCodec,
                      });
                    }
                  } else if (!emittedMeta) {
                    emittedMeta = true;
                    callbacks.onMeta({
                      mode: 'h264',
                      width: streamWidth,
                      height: streamHeight,
                      codec: latestCodec,
                    });
                  }

                  hasEmittedVideo = true;
                  clearHandshakeTimer();
                  callbacks.onFrame(encodeH264WsFrame(pkt), {
                    isConfig: pkt.isConfig,
                    isKeyframe: pkt.isKeyframe,
                  });
                }
              }
            } catch {
              socket.destroy();
              finish(hasEmittedVideo ? 'error' : 'fallback');
            }
          });

          socket.onClose(() => {
            if (stopped) {
              finish('stopped');
            } else if (!receivedAnyBytes && !serverExited && Date.now() < deadline) {
              // adb forward accepts TCP before scrcpy-server binds localabstract socket and closes immediately.
              finish('retry');
            } else if (!hasEmittedVideo) {
              finish('fallback');
            } else {
              finish('error');
            }
          });

          socket.onError(() => {
            if (stopped) {
              finish('stopped');
            } else if (!receivedAnyBytes && !serverExited && Date.now() < deadline) {
              finish('retry');
            } else if (!hasEmittedVideo) {
              finish('fallback');
            } else {
              finish('error');
            }
          });
        });

        if (activeSocket === socket) {
          activeSocket = null;
        }
        socket.destroy();

        if (socketOutcome === 'stopped' || stopped) return;
        if (socketOutcome === 'retry') {
          await sleep(retryDelayMs);
          continue;
        }
        if (socketOutcome === 'error') {
          const detail = serverProc?.getStderrTail?.();
          await cleanupScrcpyResources();
          callbacks.onError(
            `scrcpy stream terminated unexpectedly on ${options.serial}${detail ? `: ${detail}` : ''}`,
          );
          return;
        }
        // 'fallback'
        break;
      }

      if (stopped) return;
      if (!hasEmittedVideo) {
        await cleanupScrcpyResources();
        if (!stopped) {
          startFallback();
          fallbackStarted = true;
        }
      }
    } catch (error) {
      if (!stopped && !fallbackStarted) {
        await cleanupScrcpyResources();
        if (!stopped) {
          startFallback();
          fallbackStarted = true;
        }
      } else if (!stopped) {
        callbacks.onError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (!fallbackStarted) {
        await cleanupScrcpyResources();
      }
      doneResolve();
    }
  })();

  return {
    async stop() {
      if (stopped) {
        await donePromise;
        if (pngFallbackHandle) await pngFallbackHandle.stop();
        await cleanupScrcpyResources();
        return;
      }
      stopped = true;
      clearHandshakeTimer();
      abortSocketWait?.();
      if (pngFallbackHandle) {
        await pngFallbackHandle.stop();
      }
      await cleanupScrcpyResources();
      await donePromise;
    },
  };
}
