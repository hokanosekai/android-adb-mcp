import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig } from '../src/runtime/config.ts';
import { createBunFs, createBunLogcatSpawn, createBunProcessRun } from '../src/runtime/process.ts';
import { createJsonStore, createMemoryState } from '../src/runtime/store.ts';
import { storeKeyForWorkspace, WorkspaceResolver } from '../src/runtime/workspace.ts';

const tempDirs: string[] = [];

async function makeTempDir(prefix = 'adb-mcp-test-'): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('loadConfig', () => {
  test('uses sane defaults when argv and env are empty', () => {
    const cfg = loadConfig([], { HOME: '/tmp/home-placeholder' });
    expect(cfg.adbPath).toBe('adb');
    expect(cfg.defaultSerial).toBe('');
    expect(cfg.logcatLines).toBe(200);
    expect(cfg.outputMaxChars).toBe(8000);
    expect(cfg.appIdOverride).toBe('');
    expect(cfg.scrcpyServerPath).toBe('');
    expect(cfg.workspace).toBe('');
    expect(cfg.dataDir).toBe('/tmp/home-placeholder/.local/share/android-adb-mcp');
    expect(cfg.skipInternalConfirm).toBe(false);
    expect(cfg.appHtmlPath).toBe('');
  });

  test('parses environment variables and bounds positive integers', () => {
    const cfg = loadConfig([], {
      HOME: '/tmp/home-placeholder',
      ADB_PATH: '/opt/android/adb',
      ADB_DEFAULT_SERIAL: 'emulator-5554',
      ADB_LOGCAT_LINES: '450',
      ADB_OUTPUT_MAX_CHARS: '16000',
      ADB_APP_ID_OVERRIDE: 'com.example.app',
      SCRCPY_SERVER_PATH: '/usr/share/scrcpy/scrcpy-server',
      ADB_WORKSPACE: '/tmp/ws',
      ADB_DATA_DIR: '/tmp/data',
      ADB_SKIP_INTERNAL_CONFIRM: 'true',
      ADB_APP_HTML: '/tmp/custom-app.html',
    });

    expect(cfg.adbPath).toBe('/opt/android/adb');
    expect(cfg.defaultSerial).toBe('emulator-5554');
    expect(cfg.logcatLines).toBe(450);
    expect(cfg.outputMaxChars).toBe(16000);
    expect(cfg.appIdOverride).toBe('com.example.app');
    expect(cfg.scrcpyServerPath).toBe('/usr/share/scrcpy/scrcpy-server');
    expect(cfg.workspace).toBe('/tmp/ws');
    expect(cfg.dataDir).toBe('/tmp/data');
    expect(cfg.skipInternalConfirm).toBe(true);
    expect(cfg.appHtmlPath).toBe('/tmp/custom-app.html');
  });

  test('falls back to defaults for invalid numeric env values and supports 1/true flags', () => {
    const cfg = loadConfig([], {
      HOME: '/tmp/home-placeholder',
      ADB_LOGCAT_LINES: '-5',
      ADB_OUTPUT_MAX_CHARS: 'not-a-number',
      ADB_SKIP_INTERNAL_CONFIRM: '1',
    });

    expect(cfg.logcatLines).toBe(200);
    expect(cfg.outputMaxChars).toBe(8000);
    expect(cfg.skipInternalConfirm).toBe(true);
  });

  test('CLI --data-dir and --workspace override environment variables', () => {
    const cfg = loadConfig(
      ['--data-dir', '/tmp/cli-data', '--workspace=/tmp/cli-ws'],
      {
        HOME: '/tmp/home-placeholder',
        ADB_DATA_DIR: '/tmp/env-data',
        ADB_WORKSPACE: '/tmp/env-ws',
      },
    );

    expect(cfg.dataDir).toBe('/tmp/cli-data');
    expect(cfg.workspace).toBe('/tmp/cli-ws');
  });
});

describe('createBunProcessRun', () => {
  test('executes a real command and returns stdout, stderr, exitCode, and truncation flags', async () => {
    const run = createBunProcessRun();
    const result = await run(['sh', '-c', 'printf "hello"; printf "warn" >&2'], { timeoutMs: 5000 });

    expect(result.stdout).toBe('hello');
    expect(result.stderr).toBe('warn');
    expect(result.exitCode).toBe(0);
    expect(result.code).toBe(0);
    expect(result.isStdoutTruncated).toBe(false);
    expect(result.isStderrTruncated).toBe(false);
  });

  test('returns non-zero exitCode when command exits with failure', async () => {
    const run = createBunProcessRun();
    const result = await run(['sh', '-c', 'exit 7'], { timeoutMs: 5000 });

    expect(result.exitCode).toBe(7);
    expect(result.code).toBe(7);
  });

  test('enforces timeoutMs by killing slow process and throwing timed out error', async () => {
    const run = createBunProcessRun();
    await expect(
      run(['sh', '-c', 'sleep 10'], { timeoutMs: 100 }),
    ).rejects.toThrow(/timed out/i);
  });

  test('caps captured stdout and stderr at maxBytes while draining cleanly', async () => {
    const run = createBunProcessRun({ maxBytes: 128 });
    const result = await run(
      ['sh', '-c', 'head -c 512 /dev/zero | tr "\\0" "A"; head -c 256 /dev/zero | tr "\\0" "B" >&2'],
      { timeoutMs: 5000 },
    );

    expect(Buffer.byteLength(result.stdout, 'utf8')).toBe(128);
    expect(Buffer.byteLength(result.stderr, 'utf8')).toBe(128);
    expect(result.stdout).toBe('A'.repeat(128));
    expect(result.stderr).toBe('B'.repeat(128));
    expect(result.isStdoutTruncated).toBe(true);
    expect(result.isStderrTruncated).toBe(true);
    expect(result.exitCode).toBe(0);
  });

  test('escalates to SIGKILL when a timed-out process traps SIGTERM', async () => {
    const dir = await makeTempDir('sigkill-');
    const pidFile = join(dir, 'child.pid');
    const run = createBunProcessRun();
    const start = Date.now();

    await expect(
      run(['sh', '-c', `echo $$ > "${pidFile}"; trap "" TERM; exec sleep 5`], { timeoutMs: 80 }),
    ).rejects.toThrow(/timed out/i);

    const pid = Number.parseInt((await readFile(pidFile, 'utf8')).trim(), 10);
    expect(Number.isFinite(pid) && pid > 0).toBe(true);

    let alive = true;
    for (let i = 0; i < 40; i += 1) {
      try {
        process.kill(pid, 0);
        await Bun.sleep(20);
      } catch {
        alive = false;
        break;
      }
    }

    expect(alive).toBe(false);
    expect(Date.now() - start).toBeLessThan(1000);
  });

  test('trims incomplete trailing multi-byte UTF-8 sequence when truncated', async () => {
    const run = createBunProcessRun({ maxBytes: 5 });
    const result = await run(['sh', '-c', 'printf "abcdé"'], { timeoutMs: 5000 });

    expect(result.stdout).toBe('abcd');
    expect(result.stdout.includes('\uFFFD')).toBe(false);
    expect(result.isStdoutTruncated).toBe(true);
  });
});

describe('createBunLogcatSpawn', () => {
  test('streams stdout lines as an AsyncIterable and supports return() termination', async () => {
    const spawn = createBunLogcatSpawn();
    const proc = spawn(['sh', '-c', 'echo line1; echo line2; sleep 5']);
    const iter = proc[Symbol.asyncIterator]();

    let collected = '';
    while (!collected.includes('line2')) {
      const next = await iter.next();
      if (next.done) break;
      collected += typeof next.value === 'string' ? next.value : '';
    }

    expect(collected).toContain('line1');
    expect(collected).toContain('line2');
    expect(typeof proc.kill).toBe('function');
    expect(proc.exited).toBeInstanceOf(Promise);

    await iter.return?.();
    const exitCode = await proc.exited;
    expect(typeof exitCode).toBe('number');
  });
});

describe('createBunFs', () => {
  test('lists files/dirs/symlinks, reads files, and resolves realPath via stat', async () => {
    const dir = await makeTempDir();
    const subDir = join(dir, 'app');
    await mkdir(subDir);
    const file = join(subDir, 'build.gradle.kts');
    await writeFile(file, 'android { defaultConfig { applicationId = "com.example.app" } }', 'utf8');
    const linkFile = join(dir, 'link.txt');
    await symlink(file, linkFile);

    const fs = createBunFs();
    const entries = await fs.list(dir);
    const appEntry = entries.find((e) => e.name === 'app');
    const linkEntry = entries.find((e) => e.name === 'link.txt');

    expect(appEntry).toBeDefined();
    expect(appEntry?.kind).toBe('dir');
    expect(appEntry?.isLink).toBe(false);

    expect(linkEntry).toBeDefined();
    expect(linkEntry?.isLink).toBe(true);

    const statLink = await fs.stat(linkFile, { resolve: true });
    expect(statLink.realPath).toBe(file);
    expect(statLink.isLink).toBe(true);
    expect(statLink.kind).toBe('file');

    const content = await fs.read(file);
    expect(content).toContain('com.example.app');
  });
});

describe('store and memory state', () => {
  test('createJsonStore persists data atomically across instances and handles concurrent writes', async () => {
    const dir = await makeTempDir();
    const store1 = createJsonStore(join(dir, 'nested', 'data'));

    expect(await store1.get('missing')).toBeUndefined();

    await Promise.all([
      store1.set('k1', { serial: 's1' }),
      store1.set('k2', { serial: 's2' }),
      store1.set('k3', 'value3'),
    ]);

    const store2 = createJsonStore(join(dir, 'nested', 'data'));
    expect(await store2.get<{ serial: string }>('k1')).toEqual({ serial: 's1' });
    expect(await store2.get<{ serial: string }>('k2')).toEqual({ serial: 's2' });
    expect(await store2.get<string>('k3')).toBe('value3');
  });

  test('createJsonStore recovers gracefully from corrupt store.json', async () => {
    const dir = await makeTempDir();
    await writeFile(join(dir, 'store.json'), '{not-valid-json', 'utf8');

    const store = createJsonStore(dir);
    expect(await store.get('anything')).toBeUndefined();

    await store.set('recovered', true);
    expect(await store.get<boolean>('recovered')).toBe(true);
  });

  test('createMemoryState supports get/set and ApprovalState-compatible slot()', async () => {
    const state = createMemoryState();
    expect(await state.get('a')).toBeUndefined();
    await state.set('a', '1');
    expect(await state.get('a')).toBe('1');

    const slot = state.slot('approval');
    expect(await slot.get()).toBe('');
    await slot.set('ser1|com.example');
    expect(await slot.get()).toBe('ser1|com.example');
  });
});

describe('WorkspaceResolver', () => {
  test('follows priority: explicit -> MCP roots -> CLI/env -> cwd marker -> null', async () => {
    const explicitDir = await makeTempDir('explicit-');
    const rootDir = await makeTempDir('root-');
    const cliDir = await makeTempDir('cli-');
    const cwdGradleDir = await makeTempDir('cwd-gradle-');
    const cwdEmptyDir = await makeTempDir('cwd-empty-');
    await writeFile(join(cwdGradleDir, 'build.gradle.kts'), '', 'utf8');

    // Tier 4: cwd without markers -> null (no-workspace mode)
    const emptyResolver = new WorkspaceResolver({ cwd: () => cwdEmptyDir });
    expect(await emptyResolver.resolve()).toBeNull();

    // Tier 4: cwd with build.gradle.kts -> cwdGradleDir
    const cwdResolver = new WorkspaceResolver({ cwd: () => cwdGradleDir });
    expect(await cwdResolver.resolve()).toBe(cwdGradleDir);

    // Tier 3: CLI/--workspace overrides cwd
    const cliResolver = new WorkspaceResolver({
      cliWorkspace: cliDir,
      cwd: () => cwdGradleDir,
    });
    expect(await cliResolver.resolve()).toBe(cliDir);

    // Tier 2: MCP roots/list overrides CLI/--workspace (skips non-file and missing dirs)
    cliResolver.setRoots([
      'https://example.com/ignored',
      pathToFileURL(join(cliDir, 'does-not-exist')).href,
      pathToFileURL(rootDir).href.replace(/^file:/, 'FILE:'),
    ]);
    expect(await cliResolver.resolve()).toBe(rootDir);

    // Tier 1: explicit arg overrides MCP roots
    expect(await cliResolver.resolve(explicitDir)).toBe(explicitDir);
  });

  test('detects .git and settings.gradle(.kts) markers in cwd fallback', async () => {
    const gitDir = await makeTempDir('cwd-git-');
    await mkdir(join(gitDir, '.git'));
    const resolver1 = new WorkspaceResolver({ cwd: () => gitDir });
    expect(await resolver1.resolve()).toBe(gitDir);

    const settingsDir = await makeTempDir('cwd-settings-');
    await writeFile(join(settingsDir, 'settings.gradle'), '', 'utf8');
    const resolver2 = new WorkspaceResolver({ cwd: () => settingsDir });
    expect(await resolver2.resolve()).toBe(settingsDir);
  });

  test('throws when explicit workspace arg does not exist or is not a directory', async () => {
    const dir = await makeTempDir();
    const file = join(dir, 'not-a-dir');
    await writeFile(file, 'hi', 'utf8');
    const resolver = new WorkspaceResolver({ cwd: () => dir });

    await expect(resolver.resolve(join(dir, 'missing'))).rejects.toThrow();
    await expect(resolver.resolve(file)).rejects.toThrow();
  });

  test('storeKeyForWorkspace returns __global__ for null and canonical path for workspace', async () => {
    const dir = await makeTempDir('ws-');
    const linkDir = join(await makeTempDir('parent-'), 'ws-link');
    await symlink(dir, linkDir);

    const fs = createBunFs();
    expect(await storeKeyForWorkspace(null, fs.stat)).toBe('__global__');
    expect(await storeKeyForWorkspace(linkDir, fs.stat)).toBe(dir);
  });
});
