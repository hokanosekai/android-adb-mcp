import { afterEach, describe, expect, test } from 'bun:test';
import { copyFile, mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  APP_RESOURCE_MIME,
  APP_RESOURCE_URI,
  WS_BOOTSTRAP_PLACEHOLDER,
  createResourceRegistry,
} from '../src/mcp/resources.ts';
import {
  describeOverlayNode,
  findBestNodeAtPoint,
  formatCommentsPayload,
} from '../ui/comments.ts';
import {
  appendLogLines,
  canvasPointToDevicePoint,
  computeFrameMeanDiff,
  concatAnnexBConfigAndFrame,
  filterLogLines,
  parseBinaryScreenFrame,
} from '../ui/helpers.ts';
import type { UiOverlayNode } from '../ui/types.ts';

const REPO_ROOT = resolve(import.meta.dir, '..');
const DIST_DIR = join(REPO_ROOT, 'dist');

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

describe('ui/helpers', () => {
  test('canvasPointToDevicePoint maps letterboxed portrait screen accurately', () => {
    // 1080x2400 portrait device inside a 600x400 wide container:
    // scale = min(600/1080, 400/2400) = 400/2400 = 1/6 -> rendered 180x400 centered at offsetX = 210, offsetY = 0
    const rect = { left: 100, top: 50, width: 600, height: 400 };

    // Click inside left letterbox bar -> null
    expect(canvasPointToDevicePoint(200, 250, rect, 1080, 2400)).toBeNull();
    // Click inside right letterbox bar -> null
    expect(canvasPointToDevicePoint(520, 250, rect, 1080, 2400)).toBeNull();
    // Exact top-left corner of rendered phone screen (clientX = 100 + 210 = 310, clientY = 50)
    expect(canvasPointToDevicePoint(310, 50, rect, 1080, 2400)).toEqual({ x: 0, y: 0 });
    // Exact center of rendered phone screen (clientX = 100 + 300 = 400, clientY = 50 + 200 = 250)
    expect(canvasPointToDevicePoint(400, 250, rect, 1080, 2400)).toEqual({ x: 540, y: 1200 });
    // Exact bottom-right corner (clamped to max pixel 1079x2399)
    expect(canvasPointToDevicePoint(490, 450, rect, 1080, 2400)).toEqual({ x: 1079, y: 2399 });
  });

  test('canvasPointToDevicePoint maps letterboxed landscape screen and clamp option', () => {
    // 2400x1080 landscape device inside a 400x600 tall container:
    // scale = min(400/2400, 600/1080) = 400/2400 = 1/6 -> rendered 400x180 centered at offsetX = 0, offsetY = 210
    const rect = { left: 0, top: 0, width: 400, height: 600 };

    expect(canvasPointToDevicePoint(200, 100, rect, 2400, 1080)).toBeNull();
    expect(canvasPointToDevicePoint(200, 300, rect, 2400, 1080)).toEqual({ x: 1200, y: 540 });
    expect(canvasPointToDevicePoint(200, 100, rect, 2400, 1080, { clamp: true })).toEqual({
      x: 1200,
      y: 0,
    });
    expect(canvasPointToDevicePoint(Number.NaN, 100, rect, 2400, 1080)).toBeNull();
    expect(canvasPointToDevicePoint(100, 100, rect, 0, 1080)).toBeNull();

    // Downscaled scrcpy video aspect (336x720) mapped into physical device coordinates (1080x2285)
    const stageRect = { left: 0, top: 0, width: 600, height: 720 };
    // Rendered box for 336x720 inside 600x720 is 336x720 centered at offsetX = 132
    expect(
      canvasPointToDevicePoint(132, 0, stageRect, 1080, 2285, {
        renderedWidth: 336,
        renderedHeight: 720,
      }),
    ).toEqual({ x: 0, y: 0 });
    expect(
      canvasPointToDevicePoint(300, 360, stageRect, 1080, 2285, {
        renderedWidth: 336,
        renderedHeight: 720,
      }),
    ).toEqual({ x: 540, y: 1142 });
  });

  test('appendLogLines enforces bounded ring buffer capacity', () => {
    let buf = appendLogLines([], ['a', 'b', 'c'], 4);
    expect(buf).toEqual(['a', 'b', 'c']);

    buf = appendLogLines(buf, ['d', 'e', 'f'], 4);
    expect(buf).toEqual(['c', 'd', 'e', 'f']);

    buf = appendLogLines(buf, ['1', '2', '3', '4', '5'], 3);
    expect(buf).toEqual(['3', '4', '5']);

    expect(appendLogLines(buf, [], 2)).toEqual(['4', '5']);
    expect(appendLogLines(buf, ['x'], 0)).toEqual([]);
  });

  test('filterLogLines filters by threadtime level and regex/invalid-regex safely', () => {
    const lines = [
      '12-08 10:00:00.001  1234  1234 V MyApp   : verbose init',
      '12-08 10:00:00.002  1234  1234 D MyApp   : debug state',
      '12-08 10:00:00.003  1234  1234 I ActivityManager: Displayed com.example/.Main',
      '12-08 10:00:00.004  1234  1234 W MyApp   : slow frame [unclosed(',
      '12-08 10:00:00.005  1234  1234 E MyApp   : Fatal crash',
    ];

    expect(filterLogLines(lines, { level: 'W' })).toHaveLength(2);
    expect(filterLogLines(lines, { level: 'I', query: 'Displayed|Fatal' })).toHaveLength(2);

    // Invalid regex must not throw and should fall back to case-insensitive substring match.
    const invalidMatches = filterLogLines(lines, { level: 'V', query: '[unclosed(' });
    expect(invalidMatches).toEqual(['12-08 10:00:00.004  1234  1234 W MyApp   : slow frame [unclosed(']);
  });

  test('concatAnnexBConfigAndFrame and parseBinaryScreenFrame handle wire formats cleanly', () => {
    const config = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x67, 0x64]);
    const idr = new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x65, 0x88]);
    const combined = concatAnnexBConfigAndFrame(config, idr);
    expect(Array.from(combined)).toEqual([
      0x00, 0x00, 0x00, 0x01, 0x67, 0x64,
      0x00, 0x00, 0x00, 0x01, 0x65, 0x88,
    ]);

    const wsH264 = new Uint8Array(10 + idr.length);
    wsH264[0] = 0x01;
    wsH264[1] = 0x02; // keyframe
    new DataView(wsH264.buffer).setBigUint64(2, 42_000n, false);
    wsH264.set(idr, 10);

    const parsedH264 = parseBinaryScreenFrame(wsH264.buffer);
    expect(parsedH264).toEqual({
      mode: 'h264',
      isConfig: false,
      isKeyframe: true,
      ptsUs: 42_000n,
      payload: idr,
    });

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const wsPng = new Uint8Array(1 + pngBytes.length);
    wsPng[0] = 0x02;
    wsPng.set(pngBytes, 1);
    expect(parseBinaryScreenFrame(wsPng)).toEqual({
      mode: 'png',
      payload: pngBytes,
    });
  });

  test('computeFrameMeanDiff measures RGB change accurately for scroll detection', () => {
    const a = new Uint8ClampedArray([10, 20, 30, 255, 100, 100, 100, 255]);
    const same = new Uint8ClampedArray([10, 20, 30, 255, 100, 100, 100, 255]);
    const changed = new Uint8ClampedArray([40, 50, 60, 255, 130, 130, 130, 255]);
    expect(computeFrameMeanDiff(a, same)).toBe(0);
    expect(computeFrameMeanDiff(a, changed)).toBe(30);
    expect(computeFrameMeanDiff(new Uint8ClampedArray(0), a)).toBe(0);
  });
});

describe('ui/comments', () => {
  const container: UiOverlayNode = {
    left: 0,
    top: 0,
    right: 1080,
    bottom: 2400,
    text: '',
    contentDesc: '',
    resourceId: 'content',
    className: 'FrameLayout',
    clickable: false,
    enabled: true,
    focused: false,
    hierarchyPath: 'FrameLayout#content',
  };

  const buttonWrapper: UiOverlayNode = {
    left: 100,
    top: 200,
    right: 500,
    bottom: 320,
    text: '',
    contentDesc: '',
    resourceId: '',
    className: 'View',
    clickable: false,
    enabled: true,
    focused: false,
    hierarchyPath: 'FrameLayout#content > View',
  };

  const button: UiOverlayNode = {
    left: 100,
    top: 200,
    right: 500,
    bottom: 320,
    text: 'Sign In',
    contentDesc: 'Sign In Button',
    resourceId: 'btn_login',
    className: 'Button',
    clickable: true,
    enabled: true,
    focused: true,
    hierarchyPath: 'FrameLayout#content > Button#btn_login[text="Sign In"]',
  };

  const equalSiblingA: UiOverlayNode = {
    left: 600,
    top: 400,
    right: 800,
    bottom: 500,
    text: 'First',
    contentDesc: '',
    resourceId: '',
    className: 'TextView',
    clickable: false,
    enabled: true,
    focused: false,
    hierarchyPath: 'FrameLayout#content > TextView[text="First"]',
  };

  const equalSiblingB: UiOverlayNode = {
    left: 600,
    top: 400,
    right: 800,
    bottom: 500,
    text: 'Second',
    contentDesc: '',
    resourceId: '',
    className: 'TextView',
    clickable: false,
    enabled: true,
    focused: false,
    hierarchyPath: 'FrameLayout#content > TextView[text="Second"]',
  };

  test('findBestNodeAtPoint picks smallest enclosing node, applies tie-breakers, and returns null on miss', () => {
    const nodes = [container, buttonWrapper, button, equalSiblingA, equalSiblingB];

    // Smallest area wins over full-screen container, and semantic/clickable Button beats equal-area plain View wrapper.
    expect(findBestNodeAtPoint(nodes, 250, 260)).toBe(button);

    // Equal area + equal score tie-breaks to later document order (deeper/topmost child).
    expect(findBestNodeAtPoint(nodes, 700, 450)).toBe(equalSiblingB);

    // Outside button, inside container -> container.
    expect(findBestNodeAtPoint(nodes, 20, 20)).toBe(container);

    // Complete miss -> null.
    expect(findBestNodeAtPoint(nodes, 2000, 2000)).toBeNull();
    expect(findBestNodeAtPoint(nodes, Number.NaN, 100)).toBeNull();
  });

  test('describeOverlayNode summarizes element labels and fallback points cleanly', () => {
    expect(describeOverlayNode(button)).toBe('Button#btn_login "Sign In"');
    expect(describeOverlayNode({ ...button, text: '' })).toBe('Button#btn_login desc="Sign In Button"');
    expect(describeOverlayNode(null, { x: 120, y: 340 })).toBe('Screen point (120, 340)');
  });

  test('formatCommentsPayload emits concise structured text without base64', () => {
    const text = formatCommentsPayload({
      serial: 'emulator-5554',
      packageName: 'com.example.app',
      annotatedPath: '/tmp/android-adb-annotated-abc/annotated.png',
      annotatedBytes: 4096,
      comments: [
        { id: 1, text: 'Increase horizontal padding', x: 300, y: 260, node: button },
        { id: 2, text: 'Check top bar spacing', x: 540, y: 40, node: null },
      ],
    });

    expect(text).toContain('Device: emulator-5554');
    expect(text).toContain('Package: com.example.app');
    expect(text).toContain(
      'Annotated Screenshot PNG: /tmp/android-adb-annotated-abc/annotated.png (4096 bytes)',
    );
    expect(text).toContain('#1: Increase horizontal padding');
    expect(text).toContain('className: Button');
    expect(text).toContain('resourceId: btn_login');
    expect(text).toContain('text: "Sign In"');
    expect(text).toContain('contentDesc: "Sign In Button"');
    expect(text).toContain('flags: clickable=true, enabled=true, focused=true');
    expect(text).toContain('bounds: [100,200][500,320]');
    expect(text).toContain('center: (300, 260)');
    expect(text).toContain('hierarchyPath: FrameLayout#content > Button#btn_login[text="Sign In"]');
    expect(text).toContain('#2: Check top bar spacing');
    expect(text).toContain('point: (540, 40)');
    expect(text).not.toContain('data:image/png');
  });
});

describe('dist bundles & standalone execution', () => {
  test('dist/app.html is self-contained, CSP-compliant, < 2 MiB, and injects WS config cleanly', async () => {
    const appHtmlPath = join(DIST_DIR, 'app.html');
    const info = await stat(appHtmlPath);
    expect(info.size).toBeGreaterThan(1024);
    expect(info.size).toBeLessThan(2 * 1024 * 1024);

    const html = await readFile(appHtmlPath, 'utf8');
    expect(html).toContain(WS_BOOTSTRAP_PLACEHOLDER);
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+href=/i);
    expect(html).not.toMatch(/https?:\/\/(?:cdn|unpkg|jsdelivr)/i);

    const registry = createResourceRegistry({
      appHtmlPath,
      wsServer: {
        wsUrl: 'ws://127.0.0.1:45678/ws?token=testtoken123',
        connectOrigin: 'ws://127.0.0.1:45678',
        token: 'testtoken123',
      },
    });

    const readResult = await registry.readResource(APP_RESOURCE_URI);
    expect(readResult.contents[0]?.mimeType).toBe(APP_RESOURCE_MIME);
    const rendered = readResult.contents[0]?.text ?? '';
    expect(rendered).not.toContain(WS_BOOTSTRAP_PLACEHOLDER);
    expect(rendered).toContain('window.__ADB_WS_CONFIG__');
    expect(rendered).toContain('ws://127.0.0.1:45678/ws?token=testtoken123');
    expect(rendered).toContain('Android ADB');
  });

  test('dist bundles execute cleanly from an isolated directory without node_modules', async () => {
    const isolatedDir = await mkdtemp(join(tmpdir(), 'adb-standalone-'));
    tempDirs.push(isolatedDir);

    const dataDir = join(isolatedDir, 'data');
    await mkdir(dataDir, { recursive: true });

    await Promise.all([
      copyFile(join(DIST_DIR, 'server.js'), join(isolatedDir, 'server.js')),
      copyFile(join(DIST_DIR, 'app.html'), join(isolatedDir, 'app.html')),
      copyFile(join(DIST_DIR, 'pre-tool-use.js'), join(isolatedDir, 'pre-tool-use.js')),
    ]);

    // 1. Verify standalone pre-tool-use.js denies fastboot with no node_modules nearby
    const hookProc = Bun.spawn(['bun', join(isolatedDir, 'pre-tool-use.js')], {
      cwd: isolatedDir,
      stdin: new Response(
        JSON.stringify({
          tool_name: 'run_command',
          tool_input: { CommandLine: 'fastboot flash boot boot.img' },
        }),
      ),
      stdout: 'pipe',
      stderr: 'pipe',
    });

    const [hookExit, hookOut] = await Promise.all([
      hookProc.exited,
      new Response(hookProc.stdout).text(),
    ]);
    expect(hookExit).toBe(0);
    const hookJson = JSON.parse(hookOut.trim()) as { decision?: string; reason?: string };
    expect(hookJson.decision).toBe('deny');
    expect(hookJson.reason).toBeTruthy();

    // 2. Verify standalone server.js serves MCP initialize -> tools/list -> resources/list -> resources/read and exits on EOF
    const serverProc = Bun.spawn(
      ['bun', join(isolatedDir, 'server.js'), '--data-dir', dataDir],
      {
        cwd: isolatedDir,
        stdin: 'pipe',
        stdout: 'pipe',
        stderr: 'pipe',
      },
    );

    const sendRpc = (payload: Record<string, unknown>) => {
      serverProc.stdin.write(`${JSON.stringify(payload)}\n`);
    };

    const reader = serverProc.stdout.getReader();
    const decoder = new TextDecoder();
    let stdoutCarry = '';
    const readResponseById = async (targetId: number): Promise<Record<string, unknown>> => {
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        const nl = stdoutCarry.indexOf('\n');
        if (nl !== -1) {
          const line = stdoutCarry.slice(0, nl).trim();
          stdoutCarry = stdoutCarry.slice(nl + 1);
          if (!line) continue;
          const parsed = JSON.parse(line) as { id?: number } & Record<string, unknown>;
          if (parsed.id === targetId) return parsed;
          continue;
        }
        const chunk = await Promise.race([
          reader.read(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error(`Timed out waiting for JSON-RPC id ${targetId}`)), 5000),
          ),
        ]);
        if (chunk.done) {
          throw new Error(`Server stdout closed before id ${targetId}`);
        }
        stdoutCarry += decoder.decode(chunk.value, { stream: true });
      }
      throw new Error(`Timed out waiting for JSON-RPC id ${targetId}`);
    };

    try {
      sendRpc({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'standalone-test', version: '1.0.0' },
        },
      });
      const initResp = await readResponseById(1);
      expect(initResp.result).toBeDefined();

      sendRpc({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });

      sendRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} });
      const toolsResp = (await readResponseById(2)) as {
        result?: { tools?: Array<{ name: string }> };
      };
      const toolNames = toolsResp.result?.tools?.map((t) => t.name) ?? [];
      expect(toolNames).toContain('adb_open_panel');
      expect(toolNames).toContain('adb_list_devices');
      expect(toolNames).toContain('app_get_state');
      expect(toolNames).toContain('app_save_annotated_screenshot');
      expect(toolNames.length).toBe(42);

      sendRpc({ jsonrpc: '2.0', id: 3, method: 'resources/list', params: {} });
      const resListResp = (await readResponseById(3)) as {
        result?: {
          resources?: Array<{
            uri: string;
            mimeType?: string;
            _meta?: { ui?: { csp?: { connectDomains?: string[] } } };
          }>;
        };
      };
      const appRes = resListResp.result?.resources?.find((r) => r.uri === APP_RESOURCE_URI);
      expect(appRes?.mimeType).toBe(APP_RESOURCE_MIME);
      const connectDomains = appRes?._meta?.ui?.csp?.connectDomains ?? [];
      expect(connectDomains).toHaveLength(1);
      expect(connectDomains[0]).toMatch(/^ws:\/\/127\.0\.0\.1:\d+$/);

      sendRpc({
        jsonrpc: '2.0',
        id: 4,
        method: 'resources/read',
        params: { uri: APP_RESOURCE_URI },
      });
      const resReadResp = (await readResponseById(4)) as {
        result?: { contents?: Array<{ uri: string; mimeType?: string; text?: string }> };
      };
      const htmlText = resReadResp.result?.contents?.[0]?.text ?? '';
      expect(htmlText).toContain('window.__ADB_WS_CONFIG__');
      expect(htmlText).toContain(connectDomains[0]!);
      expect(htmlText).not.toContain('Android ADB panel bundle not built yet.');
      expect(htmlText).not.toContain(WS_BOOTSTRAP_PLACEHOLDER);
    } finally {
      reader.releaseLock();
      await serverProc.stdin.end();
    }

    const serverExit = await Promise.race([
      serverProc.exited,
      new Promise<number>((_, reject) =>
        setTimeout(() => {
          serverProc.kill('SIGKILL');
          reject(new Error('Standalone server did not exit cleanly on stdin EOF'));
        }, 5000),
      ),
    ]);
    expect(serverExit).toBe(0);
  });
});
