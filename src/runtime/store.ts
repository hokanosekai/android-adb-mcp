import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type JsonStore = {
  get: <T>(key: string) => Promise<T | undefined>;
  set: <T>(key: string, value: T) => Promise<void>;
  delete: (key: string) => Promise<void>;
  all: () => Promise<Record<string, unknown>>;
};

export type MemorySlot = {
  get: () => Promise<string>;
  set: (value: string) => Promise<void>;
};

export type MemoryState = {
  get: (key: string) => Promise<string | undefined>;
  set: (key: string, value: string) => Promise<void>;
  delete: (key: string) => Promise<void>;
  clear: () => Promise<void>;
  slot: (key: string) => MemorySlot;
};

async function readStoreFile(storePath: string): Promise<Record<string, unknown>> {
  try {
    const raw = await readFile(storePath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

async function writeStoreFileAtomic(dataDir: string, storePath: string, data: Record<string, unknown>): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const tmpPath = join(dataDir, `.store-${process.pid}-${randomUUID()}.tmp`);
  try {
    await writeFile(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    await rename(tmpPath, storePath);
  } catch (error) {
    try {
      await unlink(tmpPath);
    } catch {
      // Ignore cleanup errors for missing temp file.
    }
    throw error;
  }
}

/**
 * Creates a persistent JSON key-value store at `${dataDir}/store.json` with atomic writes
 * and serialized concurrent updates.
 */
export function createJsonStore(dataDir: string): JsonStore {
  const storePath = join(dataDir, 'store.json');
  let queue: Promise<void> = Promise.resolve();

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task, task);
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  return {
    get<T>(key: string): Promise<T | undefined> {
      return enqueue(async () => {
        const data = await readStoreFile(storePath);
        return Object.prototype.hasOwnProperty.call(data, key) ? (data[key] as T) : undefined;
      });
    },

    set<T>(key: string, value: T): Promise<void> {
      return enqueue(async () => {
        const data = await readStoreFile(storePath);
        data[key] = value;
        await writeStoreFileAtomic(dataDir, storePath, data);
      });
    },

    delete(key: string): Promise<void> {
      return enqueue(async () => {
        const data = await readStoreFile(storePath);
        if (!Object.prototype.hasOwnProperty.call(data, key)) return;
        delete data[key];
        await writeStoreFileAtomic(dataDir, storePath, data);
      });
    },

    all(): Promise<Record<string, unknown>> {
      return enqueue(() => readStoreFile(storePath));
    },
  };
}

/**
 * Creates an in-memory async key-value state store compatible with ApprovalState and session trackers.
 */
export function createMemoryState(): MemoryState {
  const map = new Map<string, string>();

  return {
    async get(key: string): Promise<string | undefined> {
      return map.get(key);
    },
    async set(key: string, value: string): Promise<void> {
      map.set(key, value);
    },
    async delete(key: string): Promise<void> {
      map.delete(key);
    },
    async clear(): Promise<void> {
      map.clear();
    },
    slot(key: string): MemorySlot {
      return {
        async get(): Promise<string> {
          return map.get(key) ?? '';
        },
        async set(value: string): Promise<void> {
          map.set(key, value);
        },
      };
    },
  };
}
