import { afterEach, describe, expect, test } from 'bun:test';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  ElicitRequestSchema,
  ListRootsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import type { ProcessRun } from '../src/core/adb.ts';
import { APP_RESOURCE_MIME, APP_RESOURCE_URI, buildWsBootstrapScript } from '../src/mcp/resources.ts';
import type { AdbMcpConfig } from '../src/runtime/config.ts';
import { createAdbMcpServer, type AdbMcpServerInstance, type AdbMcpServerOptions } from '../src/server.ts';
import { WorkspaceResolver } from '../src/runtime/workspace.ts';

const AGENT_TOOL_NAMES = [
  'adb_open_panel',
  'adb_list_devices',
  'adb_inspect_device',
  'adb_inspect_app',
  'adb_logcat',
  'adb_clear_logcat',
  'adb_logcat_follow',
  'adb_logcat_wait',
  'adb_get_ui_tree',
  'adb_install_apk',
  'adb_launch_app',
  'adb_stop_app',
  'adb_deploy',
  'adb_capture_screen',
  'adb_tap',
  'adb_input_text',
  'adb_read_app_file',
  'adb_tap_element',
  'adb_wait_for',
  'adb_key',
  'adb_swipe',
  'adb_pull_app_file',
  'adb_list_app_files',
  'adb_app_process',
  'adb_device_status',
  'adb_set_screen',
  'adb_set_connectivity',
  'adb_wait_device',
  'adb_screenrecord',
  'adb_screenrecord_start',
  'adb_screenrecord_stop',
  'adb_scrcpy_record',
  'adb_scrcpy_record_start',
  'adb_scrcpy_record_stop',
  'adb_demo_mode',
] as const;

const APP_ONLY_TOOL_NAMES = [
  'app_get_state',
  'app_select_target',
  'app_get_ui_tree',
  'app_device_action',
  'app_screen_frame',
  'app_logcat_poll',
  'app_save_annotated_screenshot',
] as const;

const SAMPLE_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x04, 0x38, // width 1080
  0x00, 0x00, 0x09, 0x60, // height 2400
  0x08, 0x02, 0x00, 0x00, 0x00,
]);

const SAMPLE_UI_XML = `<?xml version="1.0" encoding="UTF-8"?>
<hierarchy rotation="0">
  <node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.example.app" content-desc="" clickable="false" enabled="true" focused="false" bounds="[0,0][1080,2400]">
    <node index="0" text="Sign In" resource-id="com.example.app:id/btn_login" class="android.widget.Button" package="com.example.app" content-desc="Authorization: Bearer sk-secret-token-1234567890" clickable="true" enabled="true" focused="true" bounds="[100,200][500,320]" />
  </node>
</hierarchy>`;

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    const fn = cleanups.pop()!;
    await fn().catch(() => {});
  }
});

function makeConfig(dataDir: string, overrides: Partial<AdbMcpConfig> = {}): AdbMcpConfig {
  return {
    adbPath: 'adb',
    defaultSerial: '',
    logcatLines: 200,
    outputMaxChars: 8000,
    appIdOverride: '',
    scrcpyServerPath: '',
    workspace: '',
    dataDir,
    skipInternalConfirm: true,
    appHtmlPath: '',
    ...overrides,
  };
}

async function createLinkedHarness(
  options: AdbMcpServerOptions & {
    clientCapabilities?: Record<string, unknown>;
    roots?: Array<{ uri: string; name?: string }>;
  } = {},
): Promise<{
  app: AdbMcpServerInstance;
  client: Client;
  tempDir: string;
}> {
  const tempDir = await mkdtemp(join(tmpdir(), 'adb-mcp-test-'));
  const dataDir = join(tempDir, 'data');
  await mkdir(dataDir, { recursive: true });

  const app = createAdbMcpServer({
    ...options,
    config: options.config ?? makeConfig(dataDir),
    workspaceResolver:
      options.workspaceResolver ??
      new WorkspaceResolver({
        cliWorkspace: options.config?.workspace ?? '',
        cwd: () => tempDir,
      }),
    sleep: options.sleep ?? (async () => {}),
  });

  const client = new Client(
    { name: 'test-client', version: '1.0.0' },
    { capabilities: options.clientCapabilities ?? {} },
  );

  if (options.roots) {
    client.setRequestHandler(ListRootsRequestSchema, async () => ({
      roots: options.roots!,
    }));
  }

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([
    app.server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  cleanups.push(async () => {
    await client.close().catch(() => {});
    await app.close().catch(() => {});
    await rm(tempDir, { recursive: true, force: true }).catch(() => {});
  });

  return { app, client, tempDir };
}

function extractText(result: unknown): string {
  const content = (result as { content?: Array<{ type: string; text?: string }> }).content;
  expect(content?.[0]?.type).toBe('text');
  return content?.[0]?.text ?? '';
}

function parseJsonText(result: unknown): Record<string, unknown> {
  return JSON.parse(extractText(result)) as Record<string, unknown>;
}

describe('MCP server tools & resources', () => {
  test('tools/list exposes all 35 agent tools + 7 app-only tools with valid schemas and annotations', async () => {
    const { client } = await createLinkedHarness({
      processRun: async () => ({ stdout: 'List of devices attached\n', stderr: '', exitCode: 0, code: 0 }),
    });

    const list = await client.listTools();
    const byName = new Map(list.tools.map((t) => [t.name, t]));

    expect(list.tools.length).toBe(42);

    for (const name of AGENT_TOOL_NAMES) {
      const tool = byName.get(name);
      expect(tool).toBeDefined();
      expect(tool!.inputSchema.type).toBe('object');
      expect(tool!.annotations).toBeDefined();
      expect(tool!.annotations!.openWorldHint).toBe(false);
    }

    for (const name of APP_ONLY_TOOL_NAMES) {
      const tool = byName.get(name);
      expect(tool).toBeDefined();
      expect(tool!._meta).toEqual({ ui: { visibility: ['app'] } });
      expect(tool!.annotations?.openWorldHint).toBe(false);
    }

    const openPanel = byName.get('adb_open_panel')!;
    expect(openPanel._meta).toEqual({
      ui: { resourceUri: APP_RESOURCE_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Android ADB' },
          { type: 'global', title: 'Android ADB' },
        ],
      },
    });
  });

  test('resources/list and resources/read advertise live WS connectDomains and inject WS config without leaking token to tool responses', async () => {
    const { app, client } = await createLinkedHarness({
      processRun: async (argv) => {
        if (argv.includes('devices')) {
          return { stdout: 'List of devices attached\nser1\tdevice model:Pixel\n', stderr: '', exitCode: 0, code: 0 };
        }
        return { stdout: '', stderr: '', exitCode: 0, code: 0 };
      },
    });

    const expectedOrigin = `ws://127.0.0.1:${app.wsServer.port}`;
    expect(app.wsServer.port).toBeGreaterThan(0);

    const listed = await client.listResources();
    expect(listed.resources).toHaveLength(1);
    expect(listed.resources[0].uri).toBe(APP_RESOURCE_URI);
    expect(listed.resources[0].mimeType).toBe(APP_RESOURCE_MIME);
    expect(listed.resources[0]._meta).toEqual({
      ui: { csp: { connectDomains: [expectedOrigin] } },
    });

    const readRes = await client.readResource({ uri: APP_RESOURCE_URI });
    expect(readRes.contents).toHaveLength(1);
    const content = readRes.contents[0] as { uri: string; mimeType?: string; text?: string; _meta?: unknown };
    expect(content.uri).toBe(APP_RESOURCE_URI);
    expect(content.mimeType).toBe(APP_RESOURCE_MIME);
    expect(content._meta).toEqual({
      ui: { csp: { connectDomains: [expectedOrigin] } },
    });
    expect(content.text).toContain('window.__ADB_WS_CONFIG__');
    expect(content.text).toContain(app.wsServer.token);
    expect(content.text).toContain(expectedOrigin);

    // Calling adb_open_panel with {} works cleanly and NEVER leaks the WS token.
    const openResult = await client.callTool({ name: 'adb_open_panel', arguments: {} });
    expect(openResult.isError).toBeUndefined();
    const rawText = extractText(openResult);
    expect(rawText).not.toContain(app.wsServer.token);
    expect(rawText).not.toContain('wsUrl');
    const parsed = JSON.parse(rawText);
    expect(parsed).toMatchObject({
      ok: true,
      tab: 'devices',
      devicesCount: 1,
    });
  });

  test('buildWsBootstrapScript escapes HTML/script-breakout characters safely', () => {
    const script = buildWsBootstrapScript({
      wsUrl: 'ws://127.0.0.1:9999/ws?token=</script><script>alert(1)</script>',
      connectOrigin: 'ws://127.0.0.1:9999',
      token: 'abc</script>',
    });
    expect(script).not.toContain('</script><script>');
    expect(script).toContain('\\u003c/script\\u003e');
  });

  test('adb_list_devices and adb_logcat work end-to-end with secret redaction', async () => {
    const processRun: ProcessRun = async (argv) => {
      if (argv.includes('devices')) {
        return {
          stdout: 'List of devices attached\nemulator-5554\tdevice product:sdk model:Pixel_8\n192.168.1.50:5555\tdevice\n',
          stderr: '',
          exitCode: 0,
          code: 0,
        };
      }
      if (argv.includes('pidof')) {
        return { stdout: '4242\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('ro.build.version.sdk')) {
        return { stdout: '34\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('logcat')) {
        return {
          stdout:
            '12-08 12:00:00.001  4242  4242 I MyApp   : Authorization: Bearer sk-secret-token-1234567890\n',
          stderr: '',
          exitCode: 0,
          code: 0,
        };
      }
      return { stdout: '', stderr: '', exitCode: 0, code: 0 };
    };

    const { client } = await createLinkedHarness({ processRun });

    const devRes = await client.callTool({ name: 'adb_list_devices', arguments: {} });
    const devices = JSON.parse(extractText(devRes)) as Array<{ serial: string }>;
    expect(devices.map((d) => d.serial)).toEqual(['emulator-5554', '192.168.1.50:5555']);

    const logRes = await client.callTool({
      name: 'adb_logcat',
      arguments: { serial: 'emulator-5554', package: 'com.example.app' },
    });
    const logBody = parseJsonText(logRes as never);
    expect(logBody.lines).toContain('[REDACTED:bearer]');
    expect(logBody.lines).not.toContain('sk-secret-token-1234567890');
  });

  test('adb_install_apk enforces workspace containment, symlink escape rejection, no-workspace guard, and allowTestOnly', async () => {
    const installs: string[][] = [];
    const processRun: ProcessRun = async (argv) => {
      if (argv.includes('devices')) {
        return { stdout: 'List of devices attached\nser1\tdevice\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('install')) {
        installs.push(argv);
        if (!argv.includes('-t')) {
          return { stdout: '', stderr: 'Failure [INSTALL_FAILED_TEST_ONLY]', exitCode: 1, code: 1 };
        }
        return { stdout: 'Success\n', stderr: '', exitCode: 0, code: 0 };
      }
      return { stdout: '', stderr: '', exitCode: 0, code: 0 };
    };

    const tempWorkspace = await mkdtemp(join(tmpdir(), 'adb-ws-'));
    const outsideDir = await mkdtemp(join(tmpdir(), 'adb-outside-'));
    cleanups.push(async () => {
      await rm(tempWorkspace, { recursive: true, force: true }).catch(() => {});
      await rm(outsideDir, { recursive: true, force: true }).catch(() => {});
    });

    const apkInside = join(tempWorkspace, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
    await mkdir(join(tempWorkspace, 'app', 'build', 'outputs', 'apk', 'debug'), { recursive: true });
    await writeFile(apkInside, 'apk');

    const outsideApk = join(outsideDir, 'evil.apk');
    await writeFile(outsideApk, 'evil');
    const escapingSymlink = join(tempWorkspace, 'escape.apk');
    await symlink(outsideApk, escapingSymlink);

    // No-workspace mode (no roots, no workspace config, cwd without markers)
    const { client } = await createLinkedHarness({ processRun });

    const noWsRes = await client.callTool({
      name: 'adb_install_apk',
      arguments: { serial: 'ser1', path: 'app-debug.apk' },
    });
    expect(noWsRes.isError).toBe(true);
    expect(String(parseJsonText(noWsRes as never).message)).toContain('No workspace root is active');

    const noWsDeploy = await client.callTool({
      name: 'adb_deploy',
      arguments: { serial: 'ser1', package: 'com.example.app' },
    });
    expect(noWsDeploy.isError).toBe(true);
    expect(String(parseJsonText(noWsDeploy as never).message)).toContain('No workspace root is active');

    // Escaping symlink rejected even with explicit workspace
    const escapeRes = await client.callTool({
      name: 'adb_install_apk',
      arguments: { serial: 'ser1', path: 'escape.apk', workspace: tempWorkspace },
    });
    expect(escapeRes.isError).toBe(true);
    expect(String(parseJsonText(escapeRes as never).message)).toContain('inside the current repository');

    // allowTestOnly: false refuses retry
    const denyTestOnly = await client.callTool({
      name: 'adb_install_apk',
      arguments: {
        serial: 'ser1',
        path: 'app/build/outputs/apk/debug/app-debug.apk',
        workspace: tempWorkspace,
        allowTestOnly: false,
      },
    });
    expect(denyTestOnly.isError).toBe(true);
    expect(String(parseJsonText(denyTestOnly as never).message)).toContain('allowTestOnly is false');

    // allowTestOnly: true retries with -t and succeeds
    const allowTestOnly = await client.callTool({
      name: 'adb_install_apk',
      arguments: {
        serial: 'ser1',
        path: 'app/build/outputs/apk/debug/app-debug.apk',
        workspace: tempWorkspace,
        allowTestOnly: true,
      },
    });
    expect(allowTestOnly.isError).toBeUndefined();
    expect(parseJsonText(allowTestOnly as never).ok).toBe(true);
    expect(installs.some((argv) => argv.includes('-t'))).toBe(true);
  });

  test('app_get_state and app_select_target handle MCP roots workspace variants AND global installed-packages mode', async () => {
    const tempWorkspace = await mkdtemp(join(tmpdir(), 'adb-gradle-ws-'));
    cleanups.push(async () => {
      await rm(tempWorkspace, { recursive: true, force: true }).catch(() => {});
    });

    await mkdir(join(tempWorkspace, 'app'), { recursive: true });
    await writeFile(
      join(tempWorkspace, 'app', 'build.gradle.kts'),
      `android {
        defaultConfig {
          applicationId = "com.example.demo"
        }
      }`,
    );

    const processRun: ProcessRun = async (argv) => {
      if (argv.includes('devices')) {
        return { stdout: 'List of devices attached\nser-usb\tdevice\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('packages')) {
        return {
          stdout: 'package:com.thirdparty.one\npackage:com.thirdparty.two\n',
          stderr: '',
          exitCode: 0,
          code: 0,
        };
      }
      return { stdout: '', stderr: '', exitCode: 0, code: 0 };
    };

    // 1. Global (no-workspace) mode
    const { app: globalApp, client: globalClient } = await createLinkedHarness({ processRun });
    const globalState = parseJsonText(
      (await globalClient.callTool({ name: 'app_get_state', arguments: {} })) as never,
    );
    expect(globalState.ok).toBe(true);
    expect(globalState.workspaceMode).toBe('global');
    expect(globalState.workspace).toBeNull();
    expect(globalState.installedPackages).toEqual(['com.thirdparty.one', 'com.thirdparty.two']);
    expect(globalState.variants).toEqual([]);
    expect(globalState.wsPort).toBe(globalApp.wsServer.port);
    expect(JSON.stringify(globalState)).not.toContain(globalApp.wsServer.token);

    // Persist selection under __global__
    await globalClient.callTool({
      name: 'app_select_target',
      arguments: { serial: 'ser-usb', package: 'com.thirdparty.two' },
    });
    const afterSelect = parseJsonText(
      (await globalClient.callTool({ name: 'app_get_state', arguments: {} })) as never,
    );
    expect(afterSelect.serial).toBe('ser-usb');
    expect(afterSelect.package).toBe('com.thirdparty.two');

    // 2. Workspace mode via MCP roots/list
    const { client: wsClient, app: wsApp } = await createLinkedHarness({
      processRun,
      clientCapabilities: { roots: { listChanged: true } },
      roots: [{ uri: `file://${tempWorkspace}`, name: 'Demo' }],
    });
    await wsApp.refreshRoots();

    const wsState = parseJsonText(
      (await wsClient.callTool({ name: 'app_get_state', arguments: {} })) as never,
    );
    expect(wsState.workspaceMode).toBe('workspace');
    expect(wsState.variants).toEqual([{ name: 'main', applicationId: 'com.example.demo' }]);
    expect(wsState.package).toBe('com.example.demo');

    // Verify notifications/roots/list_changed dynamically updates workspaceResolver
    const tempWorkspace2 = await mkdtemp(join(tmpdir(), 'adb-gradle-ws2-'));
    cleanups.push(async () => {
      await rm(tempWorkspace2, { recursive: true, force: true }).catch(() => {});
    });
    await mkdir(join(tempWorkspace2, 'app'), { recursive: true });
    await writeFile(
      join(tempWorkspace2, 'app', 'build.gradle.kts'),
      `android {
        defaultConfig {
          applicationId = "com.example.updated"
        }
      }`,
    );
    wsClient.setRequestHandler(ListRootsRequestSchema, async () => ({
      roots: [{ uri: `file://${tempWorkspace2}`, name: 'Updated' }],
    }));
    await wsClient.notification({ method: 'notifications/roots/list_changed' });
    await Bun.sleep(20);
    const updatedState = parseJsonText(
      (await wsClient.callTool({ name: 'app_get_state', arguments: {} })) as never,
    );
    expect(updatedState.variants).toEqual([{ name: 'main', applicationId: 'com.example.updated' }]);
  });

  test('app_select_target persists across server restarts in store.json', async () => {
    const sharedDataDir = await mkdtemp(join(tmpdir(), 'adb-persist-'));
    cleanups.push(async () => {
      await rm(sharedDataDir, { recursive: true, force: true }).catch(() => {});
    });

    const processRun: ProcessRun = async (argv) => {
      if (argv.includes('devices')) {
        return { stdout: 'List of devices attached\nser1\tdevice\n', stderr: '', exitCode: 0, code: 0 };
      }
      return { stdout: '', stderr: '', exitCode: 0, code: 0 };
    };

    const h1 = await createLinkedHarness({ config: makeConfig(sharedDataDir), processRun });
    await h1.client.callTool({
      name: 'app_select_target',
      arguments: { serial: 'ser1', package: 'com.example.persisted' },
    });
    await h1.client.close();
    await h1.app.close();

    const h2 = await createLinkedHarness({ config: makeConfig(sharedDataDir), processRun });
    const state2 = parseJsonText(
      (await h2.client.callTool({ name: 'app_get_state', arguments: {} })) as never,
    );
    expect(state2.serial).toBe('ser1');
    expect(state2.package).toBe('com.example.persisted');
  });

  test('app_device_action tap/swipe/key bypass agent foreground focus check, screenshot tracks temp dir, app_get_ui_tree/app_screen_frame/app_logcat_poll work', async () => {
    const commands: string[][] = [];
    const processRun: ProcessRun = async (argv) => {
      commands.push(argv);
      if (argv.includes('devices')) {
        return { stdout: 'List of devices attached\nser1\tdevice\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('android-adb-panel-capture')) {
        const dir = await mkdtemp(join(tmpdir(), 'android-adb-testcap-'));
        const file = join(dir, 'screen.png');
        await writeFile(file, SAMPLE_PNG);
        return { stdout: `${file}\n${SAMPLE_PNG.byteLength}\n`, stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('dumpsys') && argv.includes('window')) {
        return {
          stdout: 'mFocusedApp=ActivityRecord{def u0 com.example.app/.MainActivity}',
          stderr: '',
          exitCode: 0,
          code: 0,
        };
      }
      if (argv.includes('uiautomator')) {
        return { stdout: SAMPLE_UI_XML, stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('pidof')) {
        return { stdout: '777\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('ro.build.version.sdk')) {
        return { stdout: '34\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('logcat')) {
        return {
          stdout: '12-08 12:00:00.001   777   777 I Tag     : Authorization: Bearer sk-secret-poll-1234567890\n',
          stderr: '',
          exitCode: 0,
          code: 0,
        };
      }
      return { stdout: '', stderr: '', exitCode: 0, code: 0 };
    };

    const { client, app } = await createLinkedHarness({
      processRun,
      execRaw: async () => ({ ok: true, stdout: SAMPLE_PNG, stderr: '' }),
    });

    // Human tap executes input tap directly without dumpsys window focus check!
    const tapRes = parseJsonText(
      (await client.callTool({
        name: 'app_device_action',
        arguments: { action: 'tap', serial: 'ser1', x: 120, y: 340 },
      })) as never,
    );
    expect(tapRes).toEqual({ ok: true, action: 'tap', serial: 'ser1', x: 120, y: 340 });
    expect(commands.some((c) => c.includes('tap') && c.includes('120') && c.includes('340'))).toBe(true);
    expect(commands.some((c) => c.includes('dumpsys'))).toBe(false);

    // Swipe & key
    const swipeRes = parseJsonText(
      (await client.callTool({
        name: 'app_device_action',
        arguments: { action: 'swipe', serial: 'ser1', x: 10, y: 20, x2: 100, y2: 200, durationMs: 250 },
      })) as never,
    );
    expect(swipeRes.ok).toBe(true);

    const keyRes = parseJsonText(
      (await client.callTool({
        name: 'app_device_action',
        arguments: { action: 'key', serial: 'ser1', key: 'BACK' },
      })) as never,
    );
    expect(keyRes.ok).toBe(true);

    // Screenshot creates temp PNG & cleanup removes it
    const shotRes = parseJsonText(
      (await client.callTool({
        name: 'app_device_action',
        arguments: { action: 'screenshot', serial: 'ser1' },
      })) as never,
    );
    expect(shotRes.ok).toBe(true);
    expect(shotRes.bytes).toBe(SAMPLE_PNG.byteLength);
    const shotPath = String(shotRes.path);
    expect(await Bun.file(shotPath).exists()).toBe(true);

    // UI tree overlay with redaction
    const uiRes = parseJsonText(
      (await client.callTool({
        name: 'app_get_ui_tree',
        arguments: { serial: 'ser1', package: 'com.example.app' },
      })) as never,
    );
    expect(uiRes.ok).toBe(true);
    expect(Array.isArray(uiRes.nodes)).toBe(true);
    expect((uiRes.nodes as Array<{ text: string; contentDesc: string }>)[1].text).toBe('Sign In');
    expect((uiRes.nodes as Array<{ contentDesc: string }>)[1].contentDesc).toContain('[REDACTED:bearer]');
    expect(String(uiRes.summary)).not.toContain('sk-secret-token-1234567890');

    // app_screen_frame fallback
    const frameRes = parseJsonText(
      (await client.callTool({ name: 'app_screen_frame', arguments: { serial: 'ser1' } })) as never,
    );
    expect(frameRes).toMatchObject({
      ok: true,
      mimeType: 'image/png',
      width: 1080,
      height: 2400,
      dataBase64: Buffer.from(SAMPLE_PNG).toString('base64'),
    });

    // app_logcat_poll fallback
    const pollRes = parseJsonText(
      (await client.callTool({
        name: 'app_logcat_poll',
        arguments: { serial: 'ser1', package: 'com.example.app', lines: 50 },
      })) as never,
    );
    expect(pollRes.ok).toBe(true);
    expect((pollRes.lines as string[])[0]).toContain('[REDACTED:bearer]');
    expect((pollRes.lines as string[])[0]).not.toContain('sk-secret-poll-1234567890');

    await app.close();
    expect(await Bun.file(shotPath).exists()).toBe(false);
  });

  test('recording start/stop pauses and resumes WS screen streaming and notifies connected WS subscriber', async () => {
    let streamStarts = 0;
    let streamStops = 0;

    let alive = true;
    const processRun: ProcessRun = async (argv) => {
      if (argv.includes('devices')) {
        return { stdout: 'List of devices attached\nser1\tdevice\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('dumpsys') && argv.includes('window')) {
        return {
          stdout: 'mFocusedApp=ActivityRecord{def u0 com.example.app/.MainActivity}',
          stderr: '',
          exitCode: 0,
          code: 0,
        };
      }
      if (argv[0] === 'scrcpy' && argv[1] === '--version') {
        return { stdout: 'scrcpy 3.1\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv[0] === 'sh' && argv[2]?.includes('nohup')) {
        alive = true;
        return {
          stdout: '/tmp/android-adb-scrcpy-test1\n/tmp/android-adb-scrcpy-test1/scrcpy.mp4\n99999\n',
          stderr: '',
          exitCode: 0,
          code: 0,
        };
      }
      if (argv[0] === 'sh' && argv[2]?.includes('kill -s')) {
        alive = false;
        return { stdout: '', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv[0] === 'sh' && argv[2]?.includes('ps -p')) {
        return { stdout: '', stderr: '', exitCode: alive ? 0 : 1, code: alive ? 0 : 1 };
      }
      if (argv[0] === 'sh' && argv[2]?.includes('ffprobe')) {
        return { stdout: 'ok 4096 2.5\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv[0] === 'sh' && argv[2]?.includes('rm -rf')) {
        return { stdout: '', stderr: '', exitCode: 0, code: 0 };
      }
      return { stdout: '', stderr: '', exitCode: 0, code: 0 };
    };

    const wsInputs: unknown[] = [];
    const { app, client } = await createLinkedHarness({
      processRun,
      wsDeps: {
        startScreenStream(_opts, callbacks) {
          streamStarts += 1;
          queueMicrotask(() => callbacks.onMeta({ mode: 'png', width: 100, height: 200 }));
          return {
            async stop() {
              streamStops += 1;
            },
          };
        },
        onInput(msg) {
          wsInputs.push(msg);
        },
      },
    });

    const received: Array<Record<string, unknown>> = [];
    const ws = new WebSocket(app.wsServer.wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'subscribe_screen', serial: 'ser1' }));
        ws.send(JSON.stringify({ type: 'input', serial: 'ser1', action: 'tap', x: 55, y: 66 }));
        resolve();
      };
      ws.onerror = () => reject(new Error('WS error'));
    });
    ws.onmessage = (ev) => {
      if (typeof ev.data === 'string') {
        received.push(JSON.parse(ev.data) as Record<string, unknown>);
      }
    };

    await Bun.sleep(25);
    expect(streamStarts).toBe(1);
    expect(wsInputs).toEqual([{ type: 'input', serial: 'ser1', action: 'tap', x: 55, y: 66 }]);

    const startRes = parseJsonText(
      (await client.callTool({
        name: 'adb_scrcpy_record_start',
        arguments: { serial: 'ser1', package: 'com.example.app' },
      })) as never,
    );
    expect(startRes.ok).toBe(true);
    expect(streamStops).toBe(1);
    await Bun.sleep(20);
    expect(received.some((m) => m.type === 'screen_paused' && m.reason === 'recording')).toBe(true);

    // Duplicate adb_scrcpy_record_start fails AND must NOT resume WS stream while the first recording is still active
    const dupStartRes = parseJsonText(
      (await client.callTool({
        name: 'adb_scrcpy_record_start',
        arguments: { serial: 'ser1', package: 'com.example.app' },
      })) as never,
    );
    expect(dupStartRes.ok).toBe(false);
    await Bun.sleep(20);
    expect(streamStarts).toBe(1);

    const stopRes = parseJsonText(
      (await client.callTool({
        name: 'adb_scrcpy_record_stop',
        arguments: { handle: startRes.handle },
      })) as never,
    );
    expect(stopRes.ok).toBe(true);
    await Bun.sleep(20);
    expect(streamStarts).toBe(2);

    // Blocking adb_screenrecord pauses and resumes in finally even if recording fails
    const blockFail = parseJsonText(
      (await client.callTool({
        name: 'adb_screenrecord',
        arguments: { serial: 'ser1', package: 'com.example.app', durationSec: 999 },
      })) as never,
    );
    expect(blockFail.ok).toBe(false);
    expect(streamStops).toBe(2);
    await Bun.sleep(20);
    expect(streamStarts).toBe(3);

    // Panel app_device_action record_start / record_stop also pauses & resumes WS
    const panelRecStart = parseJsonText(
      await client.callTool({
        name: 'app_device_action',
        arguments: { action: 'record_start', serial: 'ser1', package: 'com.example.app' },
      }),
    );
    expect(panelRecStart.ok).toBe(true);
    expect(streamStops).toBe(3);

    const panelRecStop = parseJsonText(
      await client.callTool({
        name: 'app_device_action',
        arguments: { action: 'record_stop', serial: 'ser1' },
      }),
    );
    expect(panelRecStop.ok).toBe(true);
    await Bun.sleep(20);
    expect(streamStarts).toBe(4);

    ws.close();
  });

  test('errors are redacted and returned as structured isError responses without crashing server; elicitation works when enabled', async () => {
    const elicited: string[] = [];
    const dataDir = await mkdtemp(join(tmpdir(), 'adb-elicit-'));
    cleanups.push(async () => {
      await rm(dataDir, { recursive: true, force: true }).catch(() => {});
    });

    const { client } = await createLinkedHarness({
      config: makeConfig(dataDir, { skipInternalConfirm: false }),
      clientCapabilities: { elicitation: { form: {} } },
      processRun: async (argv) => {
        if (argv.includes('devices')) {
          return { stdout: 'List of devices attached\nser1\tdevice\n', stderr: '', exitCode: 0, code: 0 };
        }
        if (argv.includes('logcat') && argv.includes('-c')) {
          return { stdout: '', stderr: '', exitCode: 0, code: 0 };
        }
        throw new Error('ADB crash with Bearer sk-leak-secret-4567890123456');
      },
    });

    client.setRequestHandler(ElicitRequestSchema, async (req) => {
      elicited.push(req.params.message);
      return { action: 'accept', content: { confirmation: 'Yes, clear' } };
    });

    const clearRes = parseJsonText(
      (await client.callTool({
        name: 'adb_clear_logcat',
        arguments: { serial: 'ser1' },
      })) as never,
    );
    expect(clearRes.ok).toBe(true);
    expect(elicited).toHaveLength(1);

    const errRes = await client.callTool({
      name: 'adb_inspect_device',
      arguments: { serial: 'ser1' },
    });
    expect(errRes.isError).toBe(true);
    const errText = extractText(errRes);
    expect(errText).not.toContain('sk-leak-secret-4567890123456');
    expect(errText).toContain('[REDACTED:bearer]');

    // Server still responds cleanly after an error
    const stillAlive = await client.callTool({ name: 'adb_list_devices', arguments: {} });
    expect(stillAlive.isError).toBeUndefined();
  });

  test('app_device_action record_start succeeds in global no-workspace mode without a selected package or matching foreground app', async () => {
    let alive = true;
    const processRun: ProcessRun = async (argv) => {
      if (argv.includes('devices')) {
        return { stdout: 'List of devices attached\nser1\tdevice\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv.includes('dumpsys') && argv.includes('window')) {
        // Launcher/System UI in foreground rather than an app package
        return {
          stdout: 'mFocusedApp=ActivityRecord{abc u0 com.android.launcher3/.Launcher}',
          stderr: '',
          exitCode: 0,
          code: 0,
        };
      }
      if (argv[0] === 'scrcpy' && argv[1] === '--version') {
        return { stdout: 'scrcpy 3.1\n', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv[0] === 'sh' && argv[2]?.includes('nohup')) {
        alive = true;
        return {
          stdout: '/tmp/android-adb-scrcpy-global\n/tmp/android-adb-scrcpy-global/scrcpy.mp4\n88888\n',
          stderr: '',
          exitCode: 0,
          code: 0,
        };
      }
      if (argv[0] === 'sh' && argv[2]?.includes('kill -s')) {
        alive = false;
        return { stdout: '', stderr: '', exitCode: 0, code: 0 };
      }
      if (argv[0] === 'sh' && argv[2]?.includes('ps -p')) {
        return { stdout: '', stderr: '', exitCode: alive ? 0 : 1, code: alive ? 0 : 1 };
      }
      if (argv[0] === 'sh' && argv[2]?.includes('ffprobe')) {
        return { stdout: 'ok 4096 1.5\n', stderr: '', exitCode: 0, code: 0 };
      }
      return { stdout: '', stderr: '', exitCode: 0, code: 0 };
    };

    const { client } = await createLinkedHarness({ processRun });

    const startRes = parseJsonText(
      (await client.callTool({
        name: 'app_device_action',
        arguments: { action: 'record_start', serial: 'ser1' },
      })) as never,
    );
    expect(startRes.ok).toBe(true);

    const stopRes = parseJsonText(
      (await client.callTool({
        name: 'app_device_action',
        arguments: { action: 'record_stop', serial: 'ser1' },
      })) as never,
    );
    expect(stopRes.ok).toBe(true);
  });

  test('app_save_annotated_screenshot saves valid PNGs, rejects invalid or oversized payloads, and cleans up on app.close()', async () => {
    const { client, app } = await createLinkedHarness({
      processRun: async () => ({ stdout: 'List of devices attached\n', stderr: '', exitCode: 0, code: 0 }),
    });

    // Valid PNG via data URL
    const dataUrl = `data:image/png;base64,${Buffer.from(SAMPLE_PNG).toString('base64')}`;
    const saveRes = await client.callTool({
      name: 'app_save_annotated_screenshot',
      arguments: { pngBase64: dataUrl, serial: 'ser1' },
    });
    expect(saveRes.isError).toBeUndefined();
    const saved = parseJsonText(saveRes);
    expect(saved.ok).toBe(true);
    expect(saved.bytes).toBe(SAMPLE_PNG.byteLength);
    const savedPath = String(saved.path);
    expect(savedPath).toContain('android-adb-annotated-');
    expect(savedPath.endsWith('/annotated.png')).toBe(true);
    expect(await Bun.file(savedPath).exists()).toBe(true);
    const fileBytes = new Uint8Array(await Bun.file(savedPath).arrayBuffer());
    expect(fileBytes).toEqual(SAMPLE_PNG);

    // Rejects non-PNG magic header
    const badMagic = await client.callTool({
      name: 'app_save_annotated_screenshot',
      arguments: { pngBase64: Buffer.from('not a png file!').toString('base64') },
    });
    expect(badMagic.isError).toBe(true);
    expect(String(parseJsonText(badMagic).message)).toContain('magic');

    // Rejects invalid base64
    const badBase64 = await client.callTool({
      name: 'app_save_annotated_screenshot',
      arguments: { pngBase64: '!!!invalid-base64!!!' },
    });
    expect(badBase64.isError).toBe(true);

    // Rejects oversized (> 8 MiB) payload
    const oversizedBuf = Buffer.alloc(8 * 1024 * 1024 + 1, 0);
    oversizedBuf.set(SAMPLE_PNG.subarray(0, 8), 0);
    const tooBig = await client.callTool({
      name: 'app_save_annotated_screenshot',
      arguments: { pngBase64: oversizedBuf.toString('base64') },
    });
    expect(tooBig.isError).toBe(true);
    expect(String(parseJsonText(tooBig).message)).toContain('8 MiB');

    // Temp dir is cleaned up on app.close()
    await app.close();
    expect(await Bun.file(savedPath).exists()).toBe(false);
  });
});
