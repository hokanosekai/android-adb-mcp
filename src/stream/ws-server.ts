import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Server, ServerWebSocket } from 'bun';
import type { ProcessRun } from '../core/adb.ts';
import { requirePackage, type LogLevel } from '../core/diagnostics.ts';
import { validateFilterspecs } from '../core/logcat.ts';
import { redact } from '../core/redact.ts';
import { createBunProcessRun } from '../runtime/process.ts';
import {
  startLiveLogcatStream,
  type LiveLogcatCallbacks,
  type LiveLogcatOptions,
  type LogcatStreamHandle,
} from './logcat-stream.ts';
import {
  startScreenStream,
  type ScreenMeta,
  type ScreenStreamCallbacks,
  type ScreenStreamHandle,
  type ScreenStreamOptions,
} from './scrcpy-stream.ts';

export type WsInputMessage =
  | { type: 'input'; serial: string; action: 'tap'; x: number; y: number }
  | {
      type: 'input';
      serial: string;
      action: 'swipe';
      x: number;
      y: number;
      x2: number;
      y2: number;
      durationMs?: number;
    }
  | { type: 'input'; serial: string; action: 'key'; key: string }
  | { type: 'input'; serial: string; action: 'text'; text: string };

export type AdbWsServerDeps = {
  adbPath?: string;
  scrcpyServerPath?: string;
  token?: string;
  processRun?: ProcessRun;
  startScreenStream?: (
    options: ScreenStreamOptions,
    callbacks: ScreenStreamCallbacks,
  ) => ScreenStreamHandle;
  startLogcatStream?: (
    options: LiveLogcatOptions,
    callbacks: LiveLogcatCallbacks,
  ) => LogcatStreamHandle;
  onInput?: (msg: WsInputMessage) => Promise<void> | void;
};

export type AdbWsServer = {
  readonly port: number;
  readonly wsUrl: string;
  readonly connectOrigin: string;
  readonly token: string;
  pauseForRecording: (serial: string) => Promise<void>;
  resumeAfterRecording: (serial: string) => Promise<void>;
  broadcastDeviceState: (serial: string, status: string) => void;
  close: () => Promise<void>;
};

type ClientData = {
  screenSerial: string | null;
  logcatKey: string | null;
};

type ScreenEntry = {
  serial: string;
  options: { maxSize: number; maxFps: number; forcePng: boolean };
  subscribers: Set<ServerWebSocket<ClientData>>;
  handle: ScreenStreamHandle | null;
  stopping: Promise<void> | null;
  paused: boolean;
  generation: number;
  cachedMeta: ScreenMeta | null;
  cachedConfigFrame: Uint8Array | null;
  cachedPngFrame: Uint8Array | null;
};

type LogcatEntry = {
  key: string;
  options: LiveLogcatOptions;
  subscribers: Set<ServerWebSocket<ClientData>>;
  handle: LogcatStreamHandle | null;
  generation: number;
};

const SERIAL_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
const KEY_NAME_PATTERN = /^[A-Z0-9_]{1,32}$/;
const VALID_LOG_LEVELS = new Set<LogLevel>(['V', 'D', 'I', 'W', 'E', 'F']);

function isValidLoopbackHost(hostHeader: string | null, port: number): boolean {
  if (!hostHeader) return false;
  const normalized = hostHeader.trim().toLowerCase();
  return normalized === `127.0.0.1:${port}` || normalized === `localhost:${port}`;
}

function constantTimeTokenMatch(expected: string, provided: string): boolean {
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}

function sendJson(ws: ServerWebSocket<ClientData>, payload: unknown): void {
  try {
    if (ws.readyState === 1) {
      ws.sendText(JSON.stringify(payload));
    }
  } catch {
    // Socket closed mid-send.
  }
}

function sendBinary(ws: ServerWebSocket<ClientData>, bytes: Uint8Array): void {
  try {
    if (ws.readyState === 1) {
      ws.sendBinary(bytes);
    }
  } catch {
    // Socket closed mid-send.
  }
}

function validateSerial(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new Error('Missing serial.');
  }
  const serial = raw.trim();
  if (!SERIAL_PATTERN.test(serial)) {
    throw new Error('Invalid serial format.');
  }
  return serial;
}

function validateCoord(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 16384) {
    throw new Error(`${field} must be a number between 0 and 16384.`);
  }
  return Math.round(value);
}

function parseInputMessage(raw: Record<string, unknown>): WsInputMessage {
  const serial = validateSerial(raw.serial);
  const action = raw.action;

  if (action === 'tap') {
    return {
      type: 'input',
      serial,
      action: 'tap',
      x: validateCoord(raw.x, 'x'),
      y: validateCoord(raw.y, 'y'),
    };
  }

  if (action === 'swipe') {
    let durationMs: number | undefined;
    if (raw.durationMs !== undefined) {
      if (
        typeof raw.durationMs !== 'number' ||
        !Number.isFinite(raw.durationMs) ||
        raw.durationMs < 1 ||
        raw.durationMs > 10_000
      ) {
        throw new Error('durationMs must be between 1 and 10000.');
      }
      durationMs = Math.round(raw.durationMs);
    }
    return {
      type: 'input',
      serial,
      action: 'swipe',
      x: validateCoord(raw.x, 'x'),
      y: validateCoord(raw.y, 'y'),
      x2: validateCoord(raw.x2, 'x2'),
      y2: validateCoord(raw.y2, 'y2'),
      ...(durationMs !== undefined ? { durationMs } : {}),
    };
  }

  if (action === 'key') {
    if (typeof raw.key !== 'string' || !KEY_NAME_PATTERN.test(raw.key.trim())) {
      throw new Error('key must be a 1-32 character uppercase key identifier.');
    }
    return {
      type: 'input',
      serial,
      action: 'key',
      key: raw.key.trim(),
    };
  }

  if (action === 'text') {
    if (typeof raw.text !== 'string' || raw.text.length < 1 || raw.text.length > 500) {
      throw new Error('text must be between 1 and 500 characters.');
    }
    return {
      type: 'input',
      serial,
      action: 'text',
      text: raw.text,
    };
  }

  throw new Error('Unsupported input action.');
}

/**
 * Creates and immediately binds an authenticated loopback-only WebSocket server (`127.0.0.1:0`)
 * with refcounted `scrcpy-server`/PNG screen streams and redacted live logcat streams.
 */
export function createAdbWsServer(deps: AdbWsServerDeps = {}): AdbWsServer {
  const token = deps.token?.trim() || randomBytes(32).toString('hex');
  const processRun = deps.processRun ?? createBunProcessRun();
  const spawnScreen =
    deps.startScreenStream ??
    ((options, callbacks) =>
      startScreenStream(options, callbacks, {
        adbPath: deps.adbPath,
        scrcpyServerPath: deps.scrcpyServerPath,
        processRun,
      }));
  const spawnLogcat =
    deps.startLogcatStream ??
    ((options, callbacks) =>
      startLiveLogcatStream(options, callbacks, {
        adbPath: deps.adbPath,
        processRun,
      }));

  const clients = new Set<ServerWebSocket<ClientData>>();
  const screenStreams = new Map<string, ScreenEntry>();
  const logcatStreams = new Map<string, LogcatEntry>();
  const pausedRecordingSerials = new Set<string>();
  let closed = false;
  let boundPort = 0;

  const startScreenProducer = (entry: ScreenEntry) => {
    if (closed || entry.paused || entry.handle || entry.subscribers.size === 0) return;

    const gen = (entry.generation += 1);
    entry.cachedMeta = null;
    entry.cachedConfigFrame = null;
    entry.cachedPngFrame = null;

    entry.handle = spawnScreen(
      {
        serial: entry.serial,
        maxSize: entry.options.maxSize,
        maxFps: entry.options.maxFps,
        forcePng: entry.options.forcePng,
      },
      {
        onMeta(meta) {
          if (closed || entry.generation !== gen || entry.paused) return;
          entry.cachedMeta = meta;
          const message = {
            type: 'screen_meta',
            serial: entry.serial,
            mode: meta.mode,
            width: meta.width,
            height: meta.height,
            ...(meta.codec ? { codec: meta.codec } : {}),
          };
          for (const sub of entry.subscribers) {
            sendJson(sub, message);
          }
        },
        onFrame(frame, info) {
          if (closed || entry.generation !== gen || entry.paused) return;
          if (info.isConfig) {
            entry.cachedConfigFrame = frame;
          } else if (entry.cachedMeta?.mode === 'png') {
            entry.cachedPngFrame = frame;
          }
          for (const sub of entry.subscribers) {
            sendBinary(sub, frame);
          }
        },
        onError(message) {
          if (closed || entry.generation !== gen || entry.paused) return;
          const sanitized = redact(message);
          for (const sub of entry.subscribers) {
            sendJson(sub, {
              type: 'screen_error',
              serial: entry.serial,
              message: sanitized,
            });
          }
        },
      },
    );
  };

  const stopScreenProducer = async (entry: ScreenEntry) => {
    entry.generation += 1;
    const prevStopping = entry.stopping;
    const handle = entry.handle;
    entry.handle = null;
    entry.cachedMeta = null;
    entry.cachedConfigFrame = null;
    entry.cachedPngFrame = null;
    const stopTask = (async () => {
      if (prevStopping) {
        await prevStopping.catch(() => {});
      }
      if (handle) {
        await handle.stop().catch(() => {});
      }
    })();
    entry.stopping = stopTask;
    try {
      await stopTask;
    } finally {
      if (entry.stopping === stopTask) {
        entry.stopping = null;
      }
    }
  };

  const unsubscribeScreen = (ws: ServerWebSocket<ClientData>) => {
    const serial = ws.data.screenSerial;
    if (!serial) return;
    ws.data.screenSerial = null;

    const entry = screenStreams.get(serial);
    if (!entry) return;
    entry.subscribers.delete(ws);
    if (entry.subscribers.size === 0) {
      screenStreams.delete(serial);
      void stopScreenProducer(entry);
    }
  };

  const subscribeScreen = (
    ws: ServerWebSocket<ClientData>,
    raw: Record<string, unknown>,
  ) => {
    const serial = validateSerial(raw.serial);
    const maxSize =
      typeof raw.maxSize === 'number' && Number.isFinite(raw.maxSize)
        ? Math.max(240, Math.min(4096, Math.round(raw.maxSize)))
        : 720;
    const maxFps =
      typeof raw.maxFps === 'number' && Number.isFinite(raw.maxFps)
        ? Math.max(1, Math.min(120, Math.round(raw.maxFps)))
        : 30;
    const forcePng = raw.forcePng === true;

    const existing = screenStreams.get(serial);
    if (
      ws.data.screenSerial === serial &&
      existing &&
      existing.options.forcePng === forcePng
    ) {
      if (existing.paused) {
        sendJson(ws, { type: 'screen_paused', serial, reason: 'recording' });
      } else if (existing.cachedMeta) {
        sendJson(ws, {
          type: 'screen_meta',
          serial,
          mode: existing.cachedMeta.mode,
          width: existing.cachedMeta.width,
          height: existing.cachedMeta.height,
          ...(existing.cachedMeta.codec ? { codec: existing.cachedMeta.codec } : {}),
        });
        if (existing.cachedMeta.mode === 'h264' && existing.cachedConfigFrame) {
          sendBinary(ws, existing.cachedConfigFrame);
        } else if (existing.cachedMeta.mode === 'png' && existing.cachedPngFrame) {
          sendBinary(ws, existing.cachedPngFrame);
        }
      }
      return;
    }

    unsubscribeScreen(ws);
    ws.data.screenSerial = serial;

    let entry = screenStreams.get(serial);
    if (!entry) {
      entry = {
        serial,
        options: { maxSize, maxFps, forcePng },
        subscribers: new Set(),
        handle: null,
        stopping: null,
        paused: pausedRecordingSerials.has(serial),
        generation: 0,
        cachedMeta: null,
        cachedConfigFrame: null,
        cachedPngFrame: null,
      };
      screenStreams.set(serial, entry);
    } else if (entry.options.forcePng !== forcePng && !entry.paused) {
      entry.options = { maxSize, maxFps, forcePng };
      entry.subscribers.add(ws);
      const targetEntry = entry;
      void stopScreenProducer(targetEntry).then(() => {
        if (
          !closed &&
          screenStreams.get(serial) === targetEntry &&
          targetEntry.subscribers.size > 0 &&
          !targetEntry.paused &&
          !targetEntry.handle &&
          !targetEntry.stopping
        ) {
          startScreenProducer(targetEntry);
        }
      });
      return;
    }

    entry.subscribers.add(ws);

    if (entry.paused) {
      sendJson(ws, { type: 'screen_paused', serial, reason: 'recording' });
      return;
    }

    if (entry.stopping) {
      return;
    }

    if (entry.handle) {
      if (entry.cachedMeta) {
        sendJson(ws, {
          type: 'screen_meta',
          serial,
          mode: entry.cachedMeta.mode,
          width: entry.cachedMeta.width,
          height: entry.cachedMeta.height,
          ...(entry.cachedMeta.codec ? { codec: entry.cachedMeta.codec } : {}),
        });
        if (entry.cachedMeta.mode === 'h264' && entry.cachedConfigFrame) {
          sendBinary(ws, entry.cachedConfigFrame);
        } else if (entry.cachedMeta.mode === 'png' && entry.cachedPngFrame) {
          sendBinary(ws, entry.cachedPngFrame);
        }
      }
      return;
    }

    startScreenProducer(entry);
  };

  const stopLogcatProducer = async (entry: LogcatEntry) => {
    entry.generation += 1;
    const handle = entry.handle;
    entry.handle = null;
    if (handle) {
      await handle.stop().catch(() => {});
    }
  };

  const unsubscribeLogcat = (ws: ServerWebSocket<ClientData>) => {
    const key = ws.data.logcatKey;
    if (!key) return;
    ws.data.logcatKey = null;

    const entry = logcatStreams.get(key);
    if (!entry) return;
    entry.subscribers.delete(ws);
    if (entry.subscribers.size === 0) {
      logcatStreams.delete(key);
      void stopLogcatProducer(entry);
    }
  };

  const subscribeLogcat = (
    ws: ServerWebSocket<ClientData>,
    raw: Record<string, unknown>,
  ) => {
    const serial = validateSerial(raw.serial);
    const packageName =
      typeof raw.package === 'string' && raw.package.trim()
        ? requirePackage({ package: raw.package.trim() }, '')
        : undefined;

    let tags: string[] | undefined;
    if (raw.tags !== undefined) {
      if (!Array.isArray(raw.tags) || raw.tags.some((item) => typeof item !== 'string')) {
        throw new Error('tags must be an array of strings.');
      }
      if (raw.tags.length > 0) {
        validateFilterspecs(raw.tags);
        tags = [...raw.tags];
      }
    }

    let level: LogLevel = 'V';
    if (raw.level !== undefined) {
      if (typeof raw.level !== 'string' || !VALID_LOG_LEVELS.has(raw.level as LogLevel)) {
        throw new Error('level must be one of V, D, I, W, E, F.');
      }
      level = raw.level as LogLevel;
    }

    const key = `${serial}\0${packageName ?? ''}\0${(tags ?? []).join(',')}\0${level}`;
    if (ws.data.logcatKey === key && logcatStreams.has(key)) {
      return;
    }

    unsubscribeLogcat(ws);
    ws.data.logcatKey = key;

    let entry = logcatStreams.get(key);
    if (!entry) {
      entry = {
        key,
        options: {
          serial,
          ...(packageName ? { packageName } : {}),
          ...(tags ? { tags } : {}),
          level,
        },
        subscribers: new Set(),
        handle: null,
        generation: 0,
      };
      logcatStreams.set(key, entry);
    }

    entry.subscribers.add(ws);

    if (!entry.handle && !closed) {
      const gen = (entry.generation += 1);
      entry.handle = spawnLogcat(entry.options, {
        onBatch(lines) {
          if (closed || !entry || entry.generation !== gen || lines.length === 0) return;
          const payload = {
            type: 'logcat_batch',
            serial,
            lines,
          };
          for (const sub of entry.subscribers) {
            sendJson(sub, payload);
          }
        },
        onError(message) {
          if (closed || !entry || entry.generation !== gen) return;
          const sanitized = redact(message);
          for (const sub of entry.subscribers) {
            sendJson(sub, {
              type: 'screen_error',
              serial,
              message: sanitized,
            });
          }
        },
      });
    }
  };

  const server: Server<ClientData> = Bun.serve<ClientData>({
    hostname: '127.0.0.1',
    port: 0,
    fetch(req, srv) {
      const port = srv.port ?? boundPort;
      if (!isValidLoopbackHost(req.headers.get('host'), port)) {
        return new Response('Forbidden', { status: 403 });
      }

      const url = new URL(req.url, `http://127.0.0.1:${port}`);
      if (url.pathname !== '/ws') {
        return new Response('Not Found', { status: 404 });
      }

      const providedToken = url.searchParams.get('token') ?? '';
      if (!constantTimeTokenMatch(token, providedToken)) {
        return new Response('Unauthorized', { status: 401 });
      }

      // Accept Origin: null and opaque/sandboxed iframe origins; security relies on loopback bind + 256-bit token.
      const upgraded = srv.upgrade(req, {
        data: {
          screenSerial: null,
          logcatKey: null,
        },
      });
      if (!upgraded) {
        return new Response('WebSocket upgrade required', { status: 426 });
      }
      return undefined;
    },
    websocket: {
      open(ws) {
        if (closed) {
          ws.close(1001, 'Server closing');
          return;
        }
        clients.add(ws);
      },
      async message(ws, rawMessage) {
        if (closed || typeof rawMessage !== 'string') return;
        let msg: unknown;
        try {
          msg = JSON.parse(rawMessage);
        } catch {
          sendJson(ws, { type: 'screen_error', serial: '', message: 'Invalid JSON message.' });
          return;
        }
        if (!msg || typeof msg !== 'object' || Array.isArray(msg)) {
          sendJson(ws, { type: 'screen_error', serial: '', message: 'Control message must be a JSON object.' });
          return;
        }

        const record = msg as Record<string, unknown>;
        const serialHint = typeof record.serial === 'string' ? record.serial : '';

        try {
          switch (record.type) {
            case 'subscribe_screen':
              subscribeScreen(ws, record);
              break;
            case 'unsubscribe_screen':
              unsubscribeScreen(ws);
              break;
            case 'subscribe_logcat':
              subscribeLogcat(ws, record);
              break;
            case 'unsubscribe_logcat':
              unsubscribeLogcat(ws);
              break;
            case 'input': {
              const parsed = parseInputMessage(record);
              if (deps.onInput) {
                await deps.onInput(parsed);
              }
              break;
            }
            default:
              sendJson(ws, {
                type: 'screen_error',
                serial: serialHint,
                message: `Unknown message type: ${String(record.type)}`,
              });
          }
        } catch (error) {
          sendJson(ws, {
            type: 'screen_error',
            serial: serialHint,
            message: redact(error instanceof Error ? error.message : String(error)),
          });
        }
      },
      close(ws) {
        clients.delete(ws);
        unsubscribeScreen(ws);
        unsubscribeLogcat(ws);
      },
    },
  });

  boundPort = server.port ?? 0;
  if (!boundPort) {
    throw new Error('Failed to bind ephemeral loopback WebSocket port.');
  }

  const connectOrigin = `ws://127.0.0.1:${boundPort}`;
  const wsUrl = `${connectOrigin}/ws?token=${token}`;

  return {
    port: boundPort,
    wsUrl,
    connectOrigin,
    token,

    async pauseForRecording(serial: string): Promise<void> {
      pausedRecordingSerials.add(serial);
      const entry = screenStreams.get(serial);
      if (!entry) return;
      entry.paused = true;
      await stopScreenProducer(entry);
      for (const sub of entry.subscribers) {
        sendJson(sub, {
          type: 'screen_paused',
          serial,
          reason: 'recording',
        });
      }
    },

    async resumeAfterRecording(serial: string): Promise<void> {
      pausedRecordingSerials.delete(serial);
      const entry = screenStreams.get(serial);
      if (!entry || !entry.paused || closed) return;
      entry.paused = false;
      if (entry.subscribers.size > 0) {
        startScreenProducer(entry);
      }
    },

    broadcastDeviceState(serial: string, status: string): void {
      if (closed) return;
      const payload = { type: 'device_state', serial, status };
      for (const client of clients) {
        sendJson(client, payload);
      }
    },

    async close(): Promise<void> {
      if (closed) return;
      closed = true;

      const screenStops = Array.from(screenStreams.values()).map((entry) =>
        stopScreenProducer(entry),
      );
      const logcatStops = Array.from(logcatStreams.values()).map((entry) =>
        stopLogcatProducer(entry),
      );
      screenStreams.clear();
      logcatStreams.clear();
      pausedRecordingSerials.clear();

      await Promise.allSettled([...screenStops, ...logcatStops]);

      for (const client of clients) {
        try {
          client.close(1001, 'Server shutting down');
        } catch {
          // Ignore close errors.
        }
      }
      clients.clear();

      await server.stop(true);
    },
  };
}
