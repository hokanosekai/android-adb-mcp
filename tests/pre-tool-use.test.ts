import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluatePreToolUse } from '../src/hooks/pre-tool-use.ts';

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

describe('PreToolUse hook evaluation', () => {
  test('denies dangerous run_command calls (fastboot, adb reboot, pm clear)', async () => {
    const res1 = await evaluatePreToolUse({
      toolCall: { name: 'run_command', args: { CommandLine: 'fastboot flash boot x.img' } },
    });
    expect(res1.decision).toBe('deny');
    expect(res1.reason).toBeTruthy();

    const res2 = await evaluatePreToolUse({
      tool_name: 'run_command',
      tool_input: { command: 'adb -s ser1 reboot' },
    });
    expect(res2.decision).toBe('deny');
  });

  test('asks for mutating run_command calls (am force-stop) and allows read-only adb devices', async () => {
    const askRes = await evaluatePreToolUse({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'adb -s ser1 shell am force-stop com.example.app' },
      },
    });
    expect(askRes.decision).toBe('ask');
    expect(askRes.reason).toContain('force-stop');

    const allowRes = await evaluatePreToolUse({
      toolCall: {
        name: 'run_command',
        args: { CommandLine: 'adb -s ser1 devices' },
      },
    });
    expect(allowRes).toEqual({ decision: 'allow' });
  });

  test('scans .sh scripts invoked by run_command and denies or asks appropriately', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'adb-hook-script-'));
    tempDirs.push(dir);

    const badScript = join(dir, 'nuke.sh');
    await writeFile(badScript, '#!/bin/sh\nadb -s "$1" reboot\n');

    const denyScriptRes = await evaluatePreToolUse({
      cwd: dir,
      toolCall: { name: 'run_command', args: { CommandLine: './nuke.sh ser1' } },
    });
    expect(denyScriptRes.decision).toBe('deny');
    expect(denyScriptRes.reason).toContain('nuke.sh');

    const stopScript = join(dir, 'stop.sh');
    await writeFile(stopScript, '#!/bin/sh\nadb -s ser1 shell am force-stop com.example.app\n');

    const askScriptRes = await evaluatePreToolUse({
      cwd: dir,
      toolCall: { name: 'run_command', args: { CommandLine: `sh ${stopScript}` } },
    });
    expect(askScriptRes.decision).toBe('ask');

    const argsCwdRes = await evaluatePreToolUse({
      toolCall: { name: 'run_command', args: { CommandLine: './nuke.sh ser1', Cwd: dir } },
    });
    expect(argsCwdRes.decision).toBe('deny');
    expect(argsCwdRes.reason).toContain('nuke.sh');
  });

  test('gates call_mcp_tool and direct/prefixed mutating adb_* tools with force_ask and ask', async () => {
    const clearRes = await evaluatePreToolUse({
      toolCall: {
        name: 'call_mcp_tool',
        args: {
          ServerName: 'android-adb_android-adb',
          ToolName: 'adb_clear_logcat',
          Arguments: { serial: 'ser1' },
        },
      },
    });
    expect(clearRes.decision).toBe('force_ask');

    const sysUiRes = await evaluatePreToolUse({
      toolCall: {
        name: 'call_mcp_tool',
        args: {
          ServerName: 'android-adb',
          ToolName: 'adb_tap',
          Arguments: { serial: 'ser1', x: 10, y: 20, allowSystemUi: true },
        },
      },
    });
    expect(sysUiRes.decision).toBe('force_ask');

    const prefixedRes = await evaluatePreToolUse({
      toolCall: {
        name: 'mcp__android-adb__adb_swipe',
        args: { serial: 'ser1', direction: 'up' },
      },
    });
    expect(prefixedRes.decision).toBe('ask');

    const launchRes = await evaluatePreToolUse({
      toolCall: {
        name: 'call_mcp_tool',
        args: {
          ServerName: 'android-adb',
          ToolName: 'adb_launch_app',
          Arguments: { serial: 'ser1', package: 'com.example.app' },
        },
      },
    });
    expect(launchRes.decision).toBe('ask');

    const directLaunchRes = await evaluatePreToolUse({
      toolCall: {
        name: 'mcp__android-adb__adb_launch_app',
        args: { serial: 'ser1' },
      },
    });
    expect(directLaunchRes.decision).toBe('ask');

    const otherServerRes = await evaluatePreToolUse({
      toolCall: {
        name: 'call_mcp_tool',
        args: {
          ServerName: 'plane_plane-mcp',
          ToolName: 'delete_work_item',
          Arguments: {},
        },
      },
    });
    expect(otherServerRes).toEqual({ decision: 'allow' });

    const mcpToolClearRes = await evaluatePreToolUse({
      toolCall: {
        name: 'mcp_tool',
        args: {
          ServerName: 'android-adb_android-adb',
          ToolName: 'adb_clear_logcat',
          Arguments: { serial: 'ser1' },
        },
      },
    });
    expect(mcpToolClearRes.decision).toBe('force_ask');

    const mcpToolSysUiRes = await evaluatePreToolUse({
      toolCall: {
        name: 'mcp_tool',
        args: {
          ServerName: 'android-adb',
          ToolName: 'adb_tap',
          Arguments: { serial: 'ser1', x: 10, y: 20, allowSystemUi: true },
        },
      },
    });
    expect(mcpToolSysUiRes.decision).toBe('force_ask');

    const mcpToolLaunchRes = await evaluatePreToolUse({
      toolCall: {
        name: 'mcp_tool',
        args: {
          ServerName: 'android-adb',
          ToolName: 'adb_launch_app',
          Arguments: { serial: 'ser1', package: 'com.example.app' },
        },
      },
    });
    expect(mcpToolLaunchRes.decision).toBe('ask');

    const mcpToolReadOnlyRes = await evaluatePreToolUse({
      toolCall: {
        name: 'mcp_tool',
        args: {
          ServerName: 'android-adb',
          ToolName: 'adb_list_devices',
          Arguments: {},
        },
      },
    });
    expect(mcpToolReadOnlyRes).toEqual({ decision: 'allow' });
  });

  test('allows read-only adb_* tools and app-only tools without confirmation', async () => {
    const readOnlyTools = [
      'adb_list_devices',
      'adb_inspect_device',
      'adb_inspect_app',
      'adb_device_status',
      'adb_app_process',
      'adb_wait_device',
      'adb_get_ui_tree',
      'adb_capture_screen',
      'adb_list_app_files',
      'adb_logcat',
      'adb_logcat_follow',
      'adb_logcat_wait',
      'adb_wait_for',
      'adb_open_panel',
      'app_device_action',
      'app_get_state',
    ];

    for (const tool of readOnlyTools) {
      const viaWrapper = await evaluatePreToolUse({
        toolCall: {
          name: 'call_mcp_tool',
          args: { ServerName: 'android-adb', ToolName: tool, Arguments: {} },
        },
      });
      expect(viaWrapper).toEqual({ decision: 'allow' });

      const direct = await evaluatePreToolUse({
        toolCall: { name: `mcp__android-adb__${tool}`, args: {} },
      });
      expect(direct).toEqual({ decision: 'allow' });
    }
  });

  test('CLI entrypoint reads stdin JSON, prints decision JSON, and fails safely on malformed input', async () => {
    const hookPath = join(import.meta.dir, '..', 'src', 'hooks', 'pre-tool-use.ts');

    const runCli = async (stdinText: string) => {
      const proc = Bun.spawn(['bun', hookPath], {
        stdin: new Response(stdinText),
        stdout: 'pipe',
        stderr: 'pipe',
      });
      const [exitCode, stdout] = await Promise.all([
        proc.exited,
        new Response(proc.stdout).text(),
      ]);
      return { exitCode, stdout: stdout.trim() };
    };

    const deny = await runCli(
      JSON.stringify({ toolCall: { name: 'run_command', args: { CommandLine: 'fastboot erase userdata' } } }),
    );
    expect(deny.exitCode).toBe(0);
    expect(JSON.parse(deny.stdout).decision).toBe('deny');

    const forceAsk = await runCli(
      JSON.stringify({
        toolCall: {
          name: 'call_mcp_tool',
          args: { ServerName: 'android-adb', ToolName: 'adb_clear_logcat', Arguments: {} },
        },
      }),
    );
    expect(forceAsk.exitCode).toBe(0);
    expect(JSON.parse(forceAsk.stdout).decision).toBe('force_ask');

    const malformed = await runCli('{not-valid-json');
    expect(malformed.exitCode).toBe(0);
    expect(JSON.parse(malformed.stdout)).toEqual({ decision: 'allow' });
  });
});
