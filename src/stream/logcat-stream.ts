import type { ProcessRun } from '../core/adb.ts';
import { requirePackage, type LogLevel } from '../core/diagnostics.ts';
import {
  parseThreadtimePid,
  parseThreadtimePriority,
  validateFilterspecs,
} from '../core/logcat.ts';
import { redact } from '../core/redact.ts';
import {
  createBunLogcatSpawn,
  createBunProcessRun,
  type BunLogcatProcess,
  type BunLogcatSpawn,
} from '../runtime/process.ts';

export type LiveLogcatOptions = {
  serial: string;
  packageName?: string;
  tags?: string[];
  level?: LogLevel;
};

export type LiveLogcatCallbacks = {
  onBatch: (lines: string[]) => void;
  onError?: (message: string) => void;
};

export type SpawnableLogcatProcess = AsyncIterable<string> & {
  kill?: (signal?: number | NodeJS.Signals) => void;
};

export type LiveLogcatSpawn = (argv: string[]) => SpawnableLogcatProcess | BunLogcatProcess;

export type LiveLogcatDeps = {
  adbPath?: string;
  processRun?: ProcessRun;
  spawn?: LiveLogcatSpawn;
  batchIntervalMs?: number;
  maxBatchLines?: number;
  maxLineLength?: number;
  pidPollIntervalMs?: number;
};

export type LogcatStreamHandle = {
  stop: () => Promise<void>;
};

const PRIORITY_RANK: Record<LogLevel, number> = {
  V: 0,
  D: 1,
  I: 2,
  W: 3,
  E: 4,
  F: 5,
};

const DEFAULT_BATCH_INTERVAL_MS = 100;
const DEFAULT_MAX_BATCH_LINES = 100;
const DEFAULT_MAX_LINE_LENGTH = 4096;
const DEFAULT_PID_POLL_INTERVAL_MS = 1000;

const sdkVersionCache = new Map<string, number>();

function isAdbDeviceFatalError(stderr: string): boolean {
  return /(?:device\s+['"]?[^'"]+['"]?\s+not found|device offline|device unauthorized|no devices\/emulators found)/i.test(
    stderr,
  );
}

function capLine(line: string, maxLen: number): string {
  if (line.length <= maxLen) return line;
  return `${line.slice(0, maxLen)}…`;
}

/**
 * Starts a live `adb -s <serial> logcat -v threadtime` stream with optional PID,
 * filterspec (`tags`), and minimum priority (`level`) filtering, secret redaction,
 * and ~100ms / 100-line batching.
 */
export function startLiveLogcatStream(
  options: LiveLogcatOptions,
  callbacks: LiveLogcatCallbacks,
  deps: LiveLogcatDeps = {},
): LogcatStreamHandle {
  const serial = options.serial.trim();
  if (!serial) {
    throw new Error('Logcat stream requires a non-empty serial.');
  }

  const packageName = options.packageName?.trim()
    ? requirePackage({ package: options.packageName.trim() }, '')
    : '';

  const tags = options.tags ? [...options.tags] : [];
  if (tags.length > 0) {
    validateFilterspecs(tags);
  }

  const level: LogLevel = options.level ?? 'V';
  if (!(level in PRIORITY_RANK)) {
    throw new Error(`Invalid logcat level: ${String(level)}.`);
  }

  const adbPath = deps.adbPath ?? 'adb';
  const processRun = deps.processRun ?? createBunProcessRun();
  const spawn = deps.spawn ?? createBunLogcatSpawn();
  const batchIntervalMs = Math.max(10, deps.batchIntervalMs ?? DEFAULT_BATCH_INTERVAL_MS);
  const maxBatchLines = Math.max(1, deps.maxBatchLines ?? DEFAULT_MAX_BATCH_LINES);
  const maxLineLength = Math.max(64, deps.maxLineLength ?? DEFAULT_MAX_LINE_LENGTH);
  const pidPollIntervalMs = Math.max(100, deps.pidPollIntervalMs ?? DEFAULT_PID_POLL_INTERVAL_MS);

  let stopped = false;
  let activeProc: SpawnableLogcatProcess | null = null;
  let activeIterator: (AsyncIterator<string> & { return?: () => Promise<IteratorResult<string>> }) | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let pidTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingPidWakeup: (() => void) | null = null;
  let batch: string[] = [];

  let doneResolve!: () => void;
  const donePromise = new Promise<void>((resolve) => {
    doneResolve = resolve;
  });

  const clearFlushTimer = () => {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
  };

  const clearPidTimer = () => {
    if (pidTimer) {
      clearTimeout(pidTimer);
      pidTimer = null;
    }
    if (pendingPidWakeup) {
      const wake = pendingPidWakeup;
      pendingPidWakeup = null;
      wake();
    }
  };

  const flush = () => {
    clearFlushTimer();
    if (batch.length === 0) return;
    const out = batch;
    batch = [];
    callbacks.onBatch(out);
  };

  const scheduleFlush = () => {
    if (flushTimer || stopped) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      flush();
    }, batchIntervalMs);
    if (typeof flushTimer.unref === 'function') flushTimer.unref();
  };

  const pushLine = (rawLine: string, pid: string | null, sdkLevel: number) => {
    const line = rawLine.replace(/\r$/, '');
    if (!line.trim()) return;

    if (pid && sdkLevel < 24) {
      if (parseThreadtimePid(line, pid) !== line) return;
    }

    if (level !== 'V') {
      const prio = parseThreadtimePriority(line);
      if (prio === null || PRIORITY_RANK[prio] < PRIORITY_RANK[level]) {
        return;
      }
    }

    // Always redact before capping length so secrets near boundaries are never partially leaked.
    const sanitized = capLine(redact(line), maxLineLength);
    batch.push(sanitized);
    if (batch.length >= maxBatchLines) {
      flush();
    } else {
      scheduleFlush();
    }
  };

  const waitPidInterval = (): Promise<void> =>
    new Promise((resolve) => {
      if (stopped) {
        resolve();
        return;
      }
      pendingPidWakeup = resolve;
      pidTimer = setTimeout(() => {
        pidTimer = null;
        if (pendingPidWakeup === resolve) {
          pendingPidWakeup = null;
        }
        resolve();
      }, pidPollIntervalMs);
      if (typeof pidTimer.unref === 'function') pidTimer.unref();
    });

  const resolveSdkLevel = async (): Promise<number> => {
    const cached = sdkVersionCache.get(serial);
    if (cached !== undefined) return cached;
    try {
      const res = await processRun(
        [adbPath, '-s', serial, 'shell', 'getprop', 'ro.build.version.sdk'],
        { timeoutMs: 3000 },
      );
      if ((res.exitCode ?? res.code ?? 1) === 0) {
        const parsed = Number.parseInt((res.stdout ?? '').trim(), 10);
        if (Number.isFinite(parsed) && parsed > 0) {
          sdkVersionCache.set(serial, parsed);
          return parsed;
        }
      }
    } catch {
      // Assume modern Android API level if getprop probe fails.
    }
    return 34;
  };

  const resolvePid = async (): Promise<string | null> => {
    while (!stopped) {
      let res;
      try {
        res = await processRun(
          [adbPath, '-s', serial, 'shell', 'pidof', packageName],
          { timeoutMs: 5000 },
        );
      } catch (err) {
        if (!stopped) {
          callbacks.onError?.(redact(err instanceof Error ? err.message : String(err)));
        }
        return null;
      }
      if (stopped) return null;

      const stderr = res.stderr ?? '';
      if ((res.exitCode ?? res.code ?? 1) !== 0 && isAdbDeviceFatalError(stderr)) {
        callbacks.onError?.(redact(stderr.trim() || `Device ${serial} unavailable.`));
        return null;
      }

      const pid = (res.stdout ?? '').trim().split(/\s+/)[0] ?? '';
      if (pid && /^\d+$/.test(pid)) {
        return pid;
      }

      await waitPidInterval();
    }
    return null;
  };

  void (async () => {
    try {
      let pid: string | null = null;
      let sdkLevel = 34;

      if (packageName) {
        pid = await resolvePid();
        if (stopped || !pid) return;
        sdkLevel = await resolveSdkLevel();
        if (stopped) return;
      }

      const argv = [adbPath, '-s', serial, 'logcat', '-v', 'threadtime'];
      if (pid && sdkLevel >= 24) {
        argv.push(`--pid=${pid}`);
      }
      if (tags.length > 0) {
        argv.push('-s', ...tags);
      }

      const proc = spawn(argv);
      activeProc = proc;
      const iterator = proc[Symbol.asyncIterator]() as AsyncIterator<string> & {
        return?: () => Promise<IteratorResult<string>>;
      };
      activeIterator = iterator;

      let carry = '';
      while (!stopped) {
        const next = await iterator.next();
        if (stopped || next.done) break;
        carry += next.value;
        const lines = carry.split('\n');
        carry = lines.pop() ?? '';
        for (const line of lines) {
          if (stopped) break;
          pushLine(line, pid, sdkLevel);
        }
      }

      if (!stopped && carry.trim()) {
        pushLine(carry, pid, sdkLevel);
      }
      flush();
    } catch (error) {
      if (!stopped) {
        callbacks.onError?.(redact(error instanceof Error ? error.message : String(error)));
      }
    } finally {
      clearFlushTimer();
      clearPidTimer();
      activeIterator = null;
      activeProc = null;
      doneResolve();
    }
  })();

  return {
    async stop() {
      if (!stopped) {
        stopped = true;
        clearPidTimer();
        flush();
        const proc = activeProc;
        const iterator = activeIterator;
        activeProc = null;
        activeIterator = null;
        try {
          proc?.kill?.('SIGTERM');
        } catch {
          // Ignore already-exited process.
        }
        try {
          await iterator?.return?.();
        } catch {
          // Ignore iterator teardown errors.
        }
      }
      await donePromise;
    },
  };
}
