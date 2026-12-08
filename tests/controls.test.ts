import { describe, expect, test } from 'bun:test';
import { controlToolSchemas, installApk, launchApp, stopApp } from '../src/core/controls.ts';

describe('explicit Android app controls', () => {
  const base = {
    repoPath: '/repo',
    stat: async (path: string) => ({ realPath: path }),
    runInstall: async (_path: string, _serial: string) => ({ ok: true, stdout: 'Success', stderr: '' }),
    run: async (_argv: string[], _serial: string) => ({ ok: true, stdout: '', stderr: '', exitCode: 0 }),
    ask: async (_question: string, _options: string[]) => 'Cancel',
  };

  test('declares optional allowTestOnly and workspace fields on adb_install_apk schema', () => {
    const installSchema = controlToolSchemas.find((tool) => tool.name === 'adb_install_apk');
    expect(installSchema).toBeDefined();
    expect(installSchema!.inputSchema.properties.allowTestOnly?.type).toBe('boolean');
    expect(installSchema!.inputSchema.properties.workspace?.type).toBe('string');
    expect(installSchema!.inputSchema.required).toEqual(['path']);
  });

  test('rejects APKs outside the canonical repo, including symlink escapes', async () => {
    const outside = await installApk({ path: '/outside/app.apk', serial: 'device-1' }, base);
    const symlinkEscape = await installApk({ path: '/repo/link.apk', serial: 'device-1' }, {
      ...base,
      stat: async (path: string) => ({ realPath: path === '/repo/link.apk' ? '/outside/secret.apk' : path }),
    });
    expect(outside.ok).toBe(false);
    expect(symlinkEscape.ok).toBe(false);
  });

  test('installs a canonical in-repo APK through the -r runner', async () => {
    const calls: string[][] = [];
    const result = await installApk({ path: 'app/build/outputs/app.apk', serial: 'wifi:5555' }, {
      ...base,
      stat: async (path: string) => ({ realPath: path }),
      runInstall: async (path, serial) => {
        calls.push([path, serial]);
        return { ok: true, stdout: 'Success', stderr: '', command: ['/tools/adb', '-s', serial, 'install', '-r', path], exitCode: 0, timedOut: false, isStdoutTruncated: true, isStderrTruncated: false, complete: false };
      },
    });
    expect(calls).toEqual([['/repo/app/build/outputs/app.apk', 'wifi:5555']]);
    expect(result.ok).toBe(true);
    expect(result.tool).toBe('adb_install_apk');
    expect(result.command).toEqual(['/tools/adb', '-s', 'wifi:5555', 'install', '-r', '/repo/app/build/outputs/app.apk']);
    expect(result.isStdoutTruncated).toBe(true);
    expect(result.complete).toBe(false);
  });

  test('asks before retrying test-only APK with -t when allowTestOnly is omitted, and does not retry on rejection', async () => {
    const calls: string[][] = [];
    const denied = await installApk({ path: '/repo/app.apk', serial: 'device-1' }, {
      ...base,
      runInstall: async (path, serial, testOnly = false) => {
        calls.push([path, serial, String(testOnly)]);
        return { ok: false, stdout: '', stderr: 'INSTALL_FAILED_TEST_ONLY' };
      },
      ask: async (question) => { expect(question).toContain('device-1'); return 'Cancel'; },
    });
    expect(denied.ok).toBe(false);
    expect(calls).toEqual([['/repo/app.apk', 'device-1', 'false']]);

    calls.length = 0;
    const dismissed = await installApk({ path: '/repo/app.apk', serial: 'device-1' }, {
      ...base,
      runInstall: async (path, serial, testOnly = false) => {
        calls.push([path, serial, String(testOnly)]);
        return { ok: false, stdout: '', stderr: 'INSTALL_FAILED_TEST_ONLY', exitCode: 1, error: 'install rejected' };
      },
      ask: async () => { throw new Error('dialog dismissed'); },
    });
    expect(dismissed.ok).toBe(false);
    expect(dismissed.message).toContain('Confirmation unavailable');
    expect(calls).toEqual([['/repo/app.apk', 'device-1', 'false']]);

    calls.length = 0;
    const accepted = await installApk({ path: '/repo/app.apk', serial: 'device-1' }, {
      ...base,
      runInstall: async (path, serial, testOnly = false) => {
        calls.push([path, serial, String(testOnly)]);
        return testOnly ? { ok: true, stdout: 'Success', stderr: '' } : { ok: false, stdout: '', stderr: 'INSTALL_FAILED_TEST_ONLY' };
      },
      ask: async () => 'Yes, install as test APK',
    });
    expect(accepted.ok).toBe(true);
    expect(calls).toEqual([['/repo/app.apk', 'device-1', 'false'], ['/repo/app.apk', 'device-1', 'true']]);
  });

  test('allowTestOnly=true retries INSTALL_FAILED_TEST_ONLY with -t without calling ask', async () => {
    const calls: string[][] = [];
    let asked = 0;
    const result = await installApk({ path: '/repo/app.apk', serial: 'device-1', allowTestOnly: true }, {
      ...base,
      runInstall: async (path, serial, testOnly = false) => {
        calls.push([path, serial, String(testOnly)]);
        return testOnly ? { ok: true, stdout: 'Success', stderr: '' } : { ok: false, stdout: '', stderr: 'INSTALL_FAILED_TEST_ONLY' };
      },
      ask: async () => { asked++; return 'Cancel'; },
    });
    expect(result.ok).toBe(true);
    expect(asked).toBe(0);
    expect(calls).toEqual([['/repo/app.apk', 'device-1', 'false'], ['/repo/app.apk', 'device-1', 'true']]);

    calls.length = 0;
    const refused = await installApk({ path: '/repo/app.apk', serial: 'device-1', allowTestOnly: false }, {
      ...base,
      runInstall: async (path, serial, testOnly = false) => {
        calls.push([path, serial, String(testOnly)]);
        return { ok: false, stdout: '', stderr: 'INSTALL_FAILED_TEST_ONLY' };
      },
      ask: async () => { asked++; return 'Yes, install as test APK'; },
    });
    expect(refused.ok).toBe(false);
    expect(asked).toBe(0);
    expect(calls).toEqual([['/repo/app.apk', 'device-1', 'false']]);
  });

  test('explains signature mismatch without attempting uninstall', async () => {
    const calls: string[][] = [];
    const result = await installApk({ path: '/repo/app.apk', serial: 'device-1' }, {
      ...base,
      runInstall: async () => ({ ok: false, stdout: '', stderr: 'INSTALL_FAILED_UPDATE_INCOMPATIBLE' }),
      run: async (argv) => { calls.push(argv); return { ok: true, stdout: '', stderr: '', exitCode: 0 }; },
    });
    expect(result.message).toContain('Uninstall it manually');
    expect(calls).toEqual([]);
  });

  test('resolves the launcher with MAIN/LAUNCHER and falls back to monkey', async () => {
    const calls: string[][] = [];
    const result = await launchApp({ package: 'com.example.app', serial: 'device-1' }, {
      ...base,
      run: async (argv) => {
        calls.push(argv);
        return argv.includes('resolve-activity')
          ? { ok: true, stdout: 'No activity found', stderr: '', exitCode: 0 }
          : { ok: true, stdout: 'Events injected: 1', stderr: '', exitCode: 0 };
      },
    });
    expect(calls[0]).toEqual(['shell', 'cmd', 'package', 'resolve-activity', '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', 'com.example.app']);
    expect(calls[1]).toEqual(['shell', 'monkey', '-p', 'com.example.app', '-c', 'android.intent.category.LAUNCHER', '1']);
    expect(result.ok).toBe(true);
  });

  test('does not run monkey after launcher resolution fails or times out', async () => {
    const calls: string[][] = [];
    const result = await launchApp({ package: 'com.example.app', serial: 'device-1' }, {
      ...base,
      run: async (argv) => {
        calls.push(argv);
        return { ok: false, stdout: '', stderr: '', exitCode: null, timedOut: true, error: 'adb command timed out', isStdoutTruncated: false, isStderrTruncated: false, complete: true };
      },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('resolve-activity');
    expect(result.timedOut).toBe(true);
    expect(result.command).toContain('resolve-activity');
  });

  test('keeps structured command errors and includes the exit code when stderr is empty', async () => {
    const result = await stopApp({ package: 'com.example.app', serial: 'device-1' }, {
      run: async () => ({ ok: false, stdout: '', stderr: '', exitCode: 7, error: 'device unauthorized', timedOut: false, isStdoutTruncated: false, isStderrTruncated: false, complete: true }),
    });
    expect(result.message).toContain('device unauthorized');
    expect(result.tool).toBe('adb_stop_app');
    expect(result.exitCode).toBe(7);
    expect(result.command).toContain('force-stop');
  });

  test('force-stops only the selected package and never clears data', async () => {
    const calls: string[][] = [];
    await stopApp({ package: 'com.example.app', serial: 'device-1' }, {
      run: async (argv) => { calls.push(argv); return { ok: true, stdout: '', stderr: '', exitCode: 0 }; },
    });
    expect(calls).toEqual([['shell', 'am', 'force-stop', 'com.example.app']]);
  });
});
