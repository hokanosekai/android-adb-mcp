import { describe, expect, test } from 'bun:test';
import { classifyBashCommand, classifyScriptInvocation } from '../src/core/bash-guard.ts';

describe('Bash ADB guard classifier', () => {
  test('leaves ordinary command argument globs alone', () => {
    for (const command of ['ls *.ts', 'rg TODO src/*.ts', 'cat foo*', 'echo a?b', 'grep foo *.log', 'timeout 1 ls *.ts', 'env ls *.ts', 'FOO=1 env ls *.ts', "env -S 'echo adb'", "echo env -S'adb reboot'"]) {
      expect(classifyBashCommand(command).kind).toBe('unrelated');
    }
  });

  test('finds adb after global flags and known wrappers', () => {
    for (const command of [
      'adb -s emulator-5554 -t 3 devices',
      'timeout 10 adb reboot',
      'env ANDROID_SERIAL=phone adb reboot',
      'nice command adb devices',
      'nohup time ./platform-tools/adb devices',
      '/opt/android/adb devices',
      './adb devices',
    ]) {
      expect(classifyBashCommand(command).kind).not.toBe('unrelated');
    }
  });

  test('refuses unresolved executable paths, unknown prefixes, malformed words and dangerous shell composition', () => {
    for (const command of [
      '$ANDROID_HOME/platform-tools/adb devices',
      'mystery-wrapper adb devices',
      'timeout 10 adb devices && adb reboot',
      'echo $(adb devices)',
      'echo `adb devices`',
      'adb "unterminated',
      'env X=$(touch /tmp/x) adb devices',
      'adb shell "getprop\npm clear com.example"',
      'a* reboot',
      './platform-tools/a* reboot',
      'timeout --foreground 10 a* reboot',
      'nice -n 10 a* reboot',
      'time -p a* reboot',
      'FOO=1 a* reboot',
      'FOO=1 ./a* reboot',
      'X=1 ./platform-tools/adb* reboot',
      'sudo adb* reboot',
      'sudo --preserve-env a* reboot',
      'sudo -u root a* reboot',
      'FOO=1 sudo --preserve-env a* reboot',
      'doas -u root a* reboot',
      'env --argv0=adb a* reboot',
      'FOO=1 env --argv0=adb a* reboot',
      'env -- a* reboot',
      'doas -- a* reboot',
      "env -S 'adb reboot'",
      "env --split-string='adb reboot'",
      'env -Sadb reboot',
      "env -S' adb reboot'",
      'FOO=1 timeout --verbose 10 a* reboot',
      'adb shell "getprop\npm clear com.example"',
      'a* reboot',
      './platform-tools/a* reboot',
    ]) {
      const result = classifyBashCommand(command);
      if (result.kind !== 'deny') throw new Error(`${command} => ${JSON.stringify(result)}`);
    }
    expect(classifyBashCommand("printf 'reboot\\n' | adb shell sh")).toMatchObject({ kind: 'deny', reason: 'Piped input to adb shell is denied.' });
    expect(classifyBashCommand('adb -s A devices; adb -s B devices').kind).toBe('deny');
  });

  test('tokenizes quoted and escaped direct arguments', () => {
    expect(classifyBashCommand('adb shell "getprop ro.build.version.release"').kind).toBe('allow');
    expect(classifyBashCommand('adb shell getprop ro\\.build\\.version\\.release').kind).toBe('allow');
    expect(classifyBashCommand('adb shell "pm clear com.example"').kind).toBe('deny');
  });

  test('denies destructive adb and fastboot commands', () => {
    for (const command of [
      'adb reboot', 'adb reboot-bootloader', 'adb root', 'adb disable-verity', 'adb remount',
      'adb uninstall com.example', 'fastboot devices', 'fastboot reboot',
      'adb shell su', 'adb shell rm /data/local/tmp/x', 'adb shell input tap 1 2',
      'adb shell pm uninstall com.example', 'adb shell pm clear com.example',
      'adb shell settings put system x y', 'adb shell wm size 100x100',
      'adb shell wm density 100', 'adb shell reboot', 'adb shell reboot bootloader',
    ]) expect(classifyBashCommand(command).kind).toBe('deny');
    expect(classifyBashCommand('adb logcat')).toMatchObject({ kind: 'deny', reason: 'add -d, or use adb_logcat / adb_logcat_follow.' });
    expect(classifyBashCommand('adb devices | cat').kind).toBe('allow');
    expect(classifyBashCommand('sleep 1; adb devices').kind).toBe('allow');
  });

  test('allows only explicit read commands and rejects blocking forms', () => {
    for (const command of [
      'adb devices', 'adb -d devices -l', 'adb logcat -d -t 20',
      'adb shell -t dumpsys window', 'adb shell -n getprop', 'adb shell -T pidof com.example',
      'adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER com.example',
      'adb exec-out screencap -p', 'adb exec-out uiautomator dump /dev/tty',
    ]) expect(classifyBashCommand(command).kind).toBe('allow');
    for (const command of [
      'adb logcat', 'adb logcat -v threadtime', 'adb wait-for-device', 'adb shell',
      'adb shell top', 'adb shell top -b', 'adb dumpsys window', 'adb foo',
      'adb logcat -d -G 8M', 'adb logcat -d --set-buffer-size 8M',
      'adb exec-out uiautomator dump /sdcard/tree.xml', 'adb exec-out uiautomator dump',
      'adb shell dumpsys batterystats --reset',
      'adb shell dumpsys battery set level 50', 'adb shell dumpsys battery unplug',
      'adb shell dumpsys deviceidle force-idle', 'adb shell dumpsys deviceidle unforce',
      'adb shell dumpsys deviceidle whitelist +com.example',
    ]) expect(classifyBashCommand(command).kind).toBe('deny');
    expect(classifyBashCommand('adb logcat -c').kind).toBe('confirm');
    expect(classifyBashCommand('adb -s emulator-5554 logcat -d --clear').kind).toBe('confirm');
  });

  test('allows recognized logcat filterspecs without a -s flag', () => {
    for (const command of ['adb logcat -d *:W', 'adb logcat -d Activity:V']) {
      expect(classifyBashCommand(command).kind).toBe('allow');
    }
  });

  test('marks mutations for confirmation, including transport changes', () => {
    for (const command of [
      'adb install app.apk', 'adb pull /sdcard/log.txt ./', 'adb push ./x /sdcard/x',
      'adb forward tcp:1234 tcp:1234', 'adb reverse tcp:1234 tcp:1234',
      'adb connect 192.0.2.1:5555', 'adb disconnect', 'adb pair 192.0.2.1:5555',
      'adb kill-server', 'adb start-server', 'adb usb', 'adb tcpip 5555',
      'adb shell am force-stop com.example', 'adb shell screencap -p',
    ]) expect(classifyBashCommand(command).kind).toBe('confirm');
  });

  test('extracts force-stop classification and serial options', () => {
    const classified = classifyBashCommand('adb -s emulator-5554 shell -t am force-stop com.example');
    expect(classified.kind).toBe('confirm');
    if (classified.kind === 'confirm') {
      expect(classified.forceStop).toBe(true);
      expect(classified.requiresSerial).toBe(true);
      expect(classified.serial).toBe('emulator-5554');
      expect(classified.reason).toBe('force-stop the application');
    }
  });

  test('connect and pair targets name their requested endpoint without requiring a device serial', () => {
    const connect = classifyBashCommand('adb connect 192.0.2.4:5555');
    const pair = classifyBashCommand('adb pair 192.0.2.4:5555 123456');
    expect(connect).toMatchObject({
      kind: 'confirm',
      binary: 'adb',
      requiresSerial: false,
      target: '192.0.2.4:5555',
      reason: 'run adb connect',
    });
    if (connect.kind === 'confirm') expect(connect.serial).toBeUndefined();
    expect(pair).toMatchObject({
      kind: 'confirm',
      binary: 'adb',
      requiresSerial: false,
      target: '192.0.2.4:5555',
      reason: 'run adb pair',
    });
  });

  test('disconnect confirmation names its endpoint or all transports, not session selection', () => {
    const targeted = classifyBashCommand('adb disconnect 192.0.2.4:5555');
    const all = classifyBashCommand('adb disconnect');
    if (targeted.kind === 'confirm') expect(targeted.target).toBe('192.0.2.4:5555');
    else throw new Error(`targeted disconnect classified as ${targeted.kind}`);
    if (all.kind === 'confirm') expect(all.target).toBe('all connected devices (no serial specified)');
    else throw new Error(`global disconnect classified as ${all.kind}`);
  });

  test('install classification carries exact serial and requiresSerial flag', () => {
    const classified = classifyBashCommand('adb -s emulator-5554 install app.apk');
    expect(classified).toEqual({
      kind: 'confirm',
      binary: 'adb',
      serial: 'emulator-5554',
      forceStop: false,
      requiresSerial: true,
      reason: 'run adb install',
    });
  });

  test('classifyScriptInvocation reads relative and absolute script files cleanly', async () => {
    const files: Record<string, string> = {
      '/workspace/scripts/reboot.sh': '#!/bin/sh\nadb reboot\n',
      '/tmp/install.sh': '#!/bin/sh\nadb -s ser1 install app.apk\n',
      '/workspace/scripts/safe.sh': '#!/bin/sh\necho hello\n',
      '/workspace/scripts/huge.sh': 'echo x\n'.repeat(50_000),
    };
    const ctx = {
      session: { cwd: () => '/workspace' },
      fs: {
        read: async (path: string) => {
          if (!(path in files)) throw new Error('ENOENT');
          return files[path];
        },
      },
    };
    expect(await classifyScriptInvocation(ctx, './scripts/reboot.sh')).toMatchObject({
      kind: 'deny',
      binary: 'adb',
    });
    expect(await classifyScriptInvocation(ctx, 'bash /tmp/install.sh')).toMatchObject({
      kind: 'confirm',
      binary: 'adb',
    });
    expect(await classifyScriptInvocation(ctx, './scripts/safe.sh')).toEqual({ kind: 'unrelated' });
    expect(await classifyScriptInvocation(ctx, './scripts/missing.sh')).toEqual({ kind: 'unrelated' });
    expect(await classifyScriptInvocation(ctx, './scripts/huge.sh')).toEqual({ kind: 'unrelated' });
  });

  test('allows safe nice and time wrapper flags before read-only adb commands', () => {
    expect(classifyBashCommand('nice -n 10 adb -s ser1 devices')).toMatchObject({ kind: 'allow', binary: 'adb' });
    expect(classifyBashCommand('time -p adb -s ser1 devices')).toMatchObject({ kind: 'allow', binary: 'adb' });
  });

  test('does not false-positive on hyphenated paths like android-adb-mcp with redirections while still denying subshell/eval adb', () => {
    expect(classifyBashCommand('cd /repo/android-adb-mcp && bun test 2>&1')).toEqual({ kind: 'unrelated' });
    expect(classifyBashCommand('ls ~/.gemini/config/plugins/android-adb/ 2>/dev/null')).toEqual({ kind: 'unrelated' });
    expect(classifyBashCommand('echo $(adb devices)')).toMatchObject({ kind: 'deny', binary: 'adb' });
    expect(classifyBashCommand('echo `fastboot reboot`')).toMatchObject({ kind: 'deny', binary: 'fastboot' });
  });
});
