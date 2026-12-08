import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';

export type ProcessRunResult = {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  code: number | null;
  isStdoutTruncated: boolean;
  isStderrTruncated: boolean;
};

export type ProcessRun = (
  argv: string[],
  options: { timeoutMs: number },
) => Promise<ProcessRunResult>;

export type BunLogcatProcess = AsyncIterable<string> & {
  stdout: ReadableStream<Uint8Array>;
  kill: (signal?: number | NodeJS.Signals) => void;
  exited: Promise<number>;
};

export type BunLogcatSpawn = (argv: string[]) => BunLogcatProcess;

export type BunFsEntry = {
  path: string;
  name: string;
  kind: 'file' | 'dir' | 'other';
  size: number;
  isLink: boolean;
};

export type BunFsStat = {
  kind: 'file' | 'dir' | 'other';
  size: number;
  isLink: boolean;
  realPath: string;
};

export type BunFs = {
  list: (path: string) => Promise<BunFsEntry[]>;
  stat: (path: string, options: { resolve: true }) => Promise<BunFsStat>;
  read: (path: string) => Promise<string>;
};

const DEFAULT_MAX_BYTES = 4 * 1024 * 1024;

type CapturedStream = {
  text: string;
  truncated: boolean;
};

async function readBoundedStream(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
  signal: AbortSignal,
): Promise<CapturedStream> {
  if (!stream) return { text: '', truncated: false };
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let keptBytes = 0;
  let truncated = false;

  const onAbort = () => {
    void reader.cancel().catch(() => {});
  };
  if (signal.aborted) {
    onAbort();
    return { text: '', truncated: false };
  }
  signal.addEventListener('abort', onAbort, { once: true });

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;

      if (keptBytes < maxBytes) {
        const remaining = maxBytes - keptBytes;
        if (value.byteLength <= remaining) {
          chunks.push(value);
          keptBytes += value.byteLength;
        } else {
          chunks.push(value.subarray(0, remaining));
          keptBytes = maxBytes;
          truncated = true;
        }
      } else {
        truncated = true;
      }
    }
  } catch {
    // Stream cancelled on timeout or child termination.
  } finally {
    signal.removeEventListener('abort', onAbort);
    reader.releaseLock();
  }

  const combined = new Uint8Array(keptBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let view: Uint8Array = combined;
  if (truncated && view.length > 0) {
    view = trimIncompleteUtf8Tail(view);
  }
  return {
    text: new TextDecoder('utf-8', { fatal: false }).decode(view),
    truncated,
  };
}

function trimIncompleteUtf8Tail(bytes: Uint8Array): Uint8Array {
  let contCount = 0;
  const minScan = Math.max(0, bytes.length - 4);
  for (let i = bytes.length - 1; i >= minScan; i -= 1) {
    const b = bytes[i];
    if ((b & 0x80) === 0) return bytes;
    if ((b & 0xc0) === 0x80) {
      contCount += 1;
      continue;
    }
    let expectedLen = 0;
    if ((b & 0xe0) === 0xc0) expectedLen = 2;
    else if ((b & 0xf0) === 0xe0) expectedLen = 3;
    else if ((b & 0xf8) === 0xf0) expectedLen = 4;
    if (expectedLen > 0 && 1 + contCount < expectedLen) {
      return bytes.subarray(0, i);
    }
    return bytes;
  }
  return bytes;
}

/**
 * Creates a Bun.spawn-backed ProcessRun implementation with timeout termination and byte-cap truncation.
 */
export function createBunProcessRun(options: { maxBytes?: number } = {}): ProcessRun {
  const maxBytes = Math.max(1, Math.floor(options.maxBytes ?? DEFAULT_MAX_BYTES));

  return async (argv, runOptions) => {
    if (!argv.length) {
      throw new Error('Command argv must not be empty.');
    }
    const timeoutMs = Math.max(1, Math.floor(runOptions.timeoutMs));
    const proc = Bun.spawn(argv, {
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
    });

    const abortController = new AbortController();
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let killEscalationTimer: ReturnType<typeof setTimeout> | undefined;

    void proc.exited.then(
      () => {
        if (killEscalationTimer) clearTimeout(killEscalationTimer);
      },
      () => {
        if (killEscalationTimer) clearTimeout(killEscalationTimer);
      },
    );

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        try {
          proc.kill('SIGTERM');
        } catch {
          // Process already exited.
        }
        killEscalationTimer = setTimeout(() => {
          try {
            proc.kill('SIGKILL');
          } catch {
            // Process already exited.
          }
          abortController.abort();
        }, 150);
        if (typeof killEscalationTimer.unref === 'function') {
          killEscalationTimer.unref();
        }
        abortController.abort();
        reject(new Error(`Command timed out after ${timeoutMs}ms`));
      }, timeoutMs);
      if (typeof timer.unref === 'function') {
        timer.unref();
      }
    });

    try {
      const runPromise = (async (): Promise<ProcessRunResult> => {
        const [exitCode, stdout, stderr] = await Promise.all([
          proc.exited,
          readBoundedStream(proc.stdout, maxBytes, abortController.signal),
          readBoundedStream(proc.stderr, maxBytes, abortController.signal),
        ]);
        if (timedOut) {
          throw new Error(`Command timed out after ${timeoutMs}ms`);
        }
        return {
          stdout: stdout.text,
          stderr: stderr.text,
          exitCode,
          code: exitCode,
          isStdoutTruncated: stdout.truncated,
          isStderrTruncated: stderr.truncated,
        };
      })();

      return await Promise.race([runPromise, timeoutPromise]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}

/**
 * Creates a Bun.spawn-backed LogcatSpawn compatible with core logcat.ts and streaming consumers.
 */
export function createBunLogcatSpawn(): BunLogcatSpawn {
  return (argv) => {
    if (!argv.length) {
      throw new Error('Logcat command argv must not be empty.');
    }
    const proc = Bun.spawn(argv, {
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
    });

    // Drain stderr in background so the subprocess never blocks on a full stderr pipe.
    if (proc.stderr) {
      const errReader = proc.stderr.getReader();
      void (async () => {
        try {
          while (!(await errReader.read()).done) {
            // discard
          }
        } catch {
          // ignore
        } finally {
          errReader.releaseLock();
        }
      })();
    }

    const kill = (signal: number | NodeJS.Signals = 'SIGTERM') => {
      try {
        proc.kill(signal);
      } catch {
        // Process already exited.
      }
    };

    return {
      stdout: proc.stdout,
      kill,
      exited: proc.exited,
      [Symbol.asyncIterator](): AsyncIterator<string> {
        const reader = proc.stdout.getReader();
        const decoder = new TextDecoder('utf-8', { fatal: false });
        let finished = false;

        return {
          async next(): Promise<IteratorResult<string>> {
            if (finished) return { done: true, value: undefined };
            while (true) {
              const { done, value } = await reader.read();
              if (finished) return { done: true, value: undefined };
              if (done) {
                finished = true;
                reader.releaseLock();
                const tail = decoder.decode();
                if (tail) return { done: false, value: tail };
                return { done: true, value: undefined };
              }
              const text = decoder.decode(value, { stream: true });
              if (text) return { done: false, value: text };
            }
          },
          async return(): Promise<IteratorResult<string>> {
            finished = true;
            kill('SIGTERM');
            try {
              await reader.cancel();
            } catch {
              // ignore
            }
            try {
              reader.releaseLock();
            } catch {
              // ignore
            }
            return { done: true, value: undefined };
          },
        };
      },
    };
  };
}

/**
 * Creates a filesystem adapter matching TargetsModApi['fs'] using node:fs/promises.
 */
export function createBunFs(): BunFs {
  return {
    async list(dirPath: string): Promise<BunFsEntry[]> {
      const entries = await readdir(dirPath, { withFileTypes: true });
      return Promise.all(
        entries.map(async (entry): Promise<BunFsEntry> => {
          const fullPath = join(dirPath, entry.name);
          const isLink = entry.isSymbolicLink();
          let size = 0;
          try {
            const info = await lstat(fullPath);
            size = info.size;
          } catch {
            size = 0;
          }
          const kind: BunFsEntry['kind'] = isLink
            ? 'other'
            : entry.isDirectory()
              ? 'dir'
              : entry.isFile()
                ? 'file'
                : 'other';
          return {
            path: fullPath,
            name: entry.name,
            kind,
            size,
            isLink,
          };
        }),
      );
    },

    async stat(targetPath: string, _options: { resolve: true }): Promise<BunFsStat> {
      const linkInfo = await lstat(targetPath);
      const isLink = linkInfo.isSymbolicLink();
      const realPath = await realpath(targetPath);
      const resolvedInfo = isLink ? await stat(realPath) : linkInfo;
      const kind: BunFsStat['kind'] = resolvedInfo.isDirectory()
        ? 'dir'
        : resolvedInfo.isFile()
          ? 'file'
          : 'other';
      return {
        kind,
        size: resolvedInfo.size,
        isLink,
        realPath,
      };
    },

    async read(filePath: string): Promise<string> {
      return readFile(filePath, 'utf8');
    },
  };
}
