import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import {
  listAdbDevices,
  runAdb,
  runAdbDiagnostic,
  runAdbInstall,
  type ProcessRun,
} from '../core/adb.ts';
import { appFileToolSchemas, runAppFileTool } from '../core/app-files.ts';
import { controlToolSchemas, installApk, launchApp, stopApp } from '../core/controls.ts';
import { deployToolSchema, runDeploy } from '../core/deploy.ts';
import {
  deviceStateToolSchemas,
  restoreAllDeviceState,
  runDeviceStateTool,
} from '../core/device-state.ts';
import {
  clearLogcat,
  diagnosticToolSchemas,
  inspectAndroidApp,
  inspectAndroidDevice,
  listAndroidDevices,
  requirePackage,
  type LogLevel,
} from '../core/diagnostics.ts';
import { FOCUS_ARGV, FOCUS_TIMEOUT_MS, focusedPackage } from '../core/focus.ts';
import { encodeAdbInputText, interactionToolSchemas, runInteraction } from '../core/interactions.ts';
import {
  createLogcatFollowController,
  filterspecTags,
  logcatWait,
  logcatWaitToolSchema,
  parseThreadtimePriority,
  snapshotLogcat,
  startLogcatStream,
  validateFilterspecs,
} from '../core/logcat.ts';
import { redact } from '../core/redact.ts';
import { cleanupAllScrcpy, runScrcpy, scrcpyToolSchemas } from '../core/scrcpy.ts';
import {
  cleanupAllRecordings,
  restoreAllDemoMode,
  runDemoMode,
  runScreenrecord,
  screenrecordToolSchemas,
} from '../core/screenrecord.ts';
import {
  chooseDevice,
  parseInstalledPackages,
  resolveCurrentRepoVariants,
  type TargetsModApi,
} from '../core/targets.ts';
import { KEY_CODES, runUiAction, uiActionToolSchemas } from '../core/ui-actions.ts';
import {
  captureUiXml,
  getUiTree,
  parseUiHierarchy,
  parseUiScreenDimensions,
  projectUiXmlBounded,
} from '../core/ui-tree.ts';
import type { AdbMcpConfig } from '../runtime/config.ts';
import {
  createBunFs,
  createBunLogcatSpawn,
  createBunProcessRun,
  type BunFs,
  type BunLogcatSpawn,
} from '../runtime/process.ts';
import {
  createJsonStore,
  createMemoryState,
  type JsonStore,
  type MemoryState,
} from '../runtime/store.ts';
import { storeKeyForWorkspace, WorkspaceResolver } from '../runtime/workspace.ts';
import { parsePngDimensions } from '../stream/scrcpy-protocol.ts';
import type { AdbWsServer } from '../stream/ws-server.ts';
import { APP_RESOURCE_URI } from './resources.ts';

type ToolInput = Record<string, unknown>;
type StoredTargets = { serial?: string; package?: string };

export type McpToolDefinition = {
  name: string;
  title?: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties?: Record<string, object>;
    required?: string[];
    additionalProperties?: boolean;
  };
  annotations: ToolAnnotations;
  _meta?: Record<string, unknown>;
};

export type ExecRawBinary = (
  argv: string[],
  options: { timeoutMs: number },
) => Promise<{ ok: boolean; stdout: Uint8Array; stderr: string }>;

export type ElicitFn = (
  question: string,
  options: string[],
) => Promise<string>;

export type AdbToolRegistryDeps = {
  config: AdbMcpConfig;
  workspaceResolver: WorkspaceResolver;
  wsServer?: Pick<
    AdbWsServer,
    'port' | 'pauseForRecording' | 'resumeAfterRecording' | 'broadcastDeviceState'
  >;
  processRun?: ProcessRun;
  logcatSpawn?: BunLogcatSpawn;
  execRaw?: ExecRawBinary;
  bunFs?: BunFs;
  jsonStore?: JsonStore;
  memoryState?: MemoryState;
  sleep?: (ms: number) => Promise<void>;
  sleepBudgetMs?: number;
  ask?: ElicitFn;
};

const SERIAL_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
const PANEL_KEY_CODES: Readonly<Record<string, number>> = {
  ...KEY_CODES,
  POWER: 26,
  VOLUME_UP: 24,
  VOLUME_DOWN: 25,
  DEL: 67,
  FORWARD_DEL: 112,
  ENTER: 66,
  TAB: 61,
  ESCAPE: 111,
  DPAD_UP: 19,
  DPAD_DOWN: 20,
  DPAD_LEFT: 21,
  DPAD_RIGHT: 22,
  MOVE_HOME: 122,
  MOVE_END: 123,
};
const VALID_LOG_LEVELS = new Set<LogLevel>(['V', 'D', 'I', 'W', 'E', 'F']);
const PRIORITY_RANK: Record<LogLevel, number> = { V: 0, D: 1, I: 2, W: 3, E: 4, F: 5 };

const UI_ACTION_TOOLS = new Set(['adb_tap_element', 'adb_wait_for', 'adb_key', 'adb_swipe']);
const INTERACTION_TOOLS = new Set([
  'adb_capture_screen',
  'adb_tap',
  'adb_input_text',
  'adb_read_app_file',
]);
const APP_FILE_TOOLS = new Set(['adb_pull_app_file', 'adb_list_app_files', 'adb_app_process']);
const DEVICE_STATE_TOOLS = new Set([
  'adb_device_status',
  'adb_set_screen',
  'adb_set_connectivity',
]);
const SCREENRECORD_TOOLS = new Set([
  'adb_screenrecord',
  'adb_screenrecord_start',
  'adb_screenrecord_stop',
]);
const SCRCPY_TOOLS = new Set([
  'adb_scrcpy_record',
  'adb_scrcpy_record_start',
  'adb_scrcpy_record_stop',
]);

const TOOL_ANNOTATIONS: Record<string, ToolAnnotations> = {
  adb_open_panel: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_list_devices: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_inspect_device: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_inspect_app: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_logcat: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_clear_logcat: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  adb_logcat_follow: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_logcat_wait: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_get_ui_tree: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_install_apk: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_launch_app: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_stop_app: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
  adb_deploy: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_capture_screen: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_tap: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_input_text: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_read_app_file: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_tap_element: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_wait_for: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_key: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_swipe: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_pull_app_file: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_list_app_files: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_app_process: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_device_status: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_set_screen: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_set_connectivity: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_wait_device: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  adb_screenrecord: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_screenrecord_start: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_screenrecord_stop: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_scrcpy_record: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_scrcpy_record_start: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_scrcpy_record_stop: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  adb_demo_mode: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_get_state: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_select_target: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_get_ui_tree: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_device_action: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  app_screen_frame: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_logcat_poll: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  app_save_annotated_screenshot: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
};

const openPanelSchema: McpToolDefinition = {
  name: 'adb_open_panel',
  title: 'Open Android ADB Panel',
  description:
    'Open the interactive Android ADB panel (Devices, Live Screen, Live Logcat) in the side pane or sidebar.',
  inputSchema: {
    type: 'object',
    properties: {
      tab: {
        type: 'string',
        enum: ['devices', 'screen', 'logs'],
        description: 'Initial tab to display.',
      },
      serial: {
        type: 'string',
        description: 'Optional ADB serial to select.',
      },
      package: {
        type: 'string',
        description: 'Optional Android applicationId to select.',
      },
      workspace: {
        type: 'string',
        description: 'Optional workspace root directory.',
      },
    },
    additionalProperties: false,
  },
  annotations: TOOL_ANNOTATIONS.adb_open_panel,
  _meta: {
    ui: { resourceUri: APP_RESOURCE_URI },
    'com.google.antigravity/ui': {
      entrypoints: [
        { type: 'aux_pane', title: 'Android ADB' },
        { type: 'global', title: 'Android ADB' },
      ],
    },
  },
};

const appOnlyMeta = { ui: { visibility: ['app'] } };

const appToolSchemas: McpToolDefinition[] = [
  {
    name: 'app_get_state',
    description: 'Fetch current devices, active selection, workspace variants, and installed packages for the UI panel.',
    inputSchema: {
      type: 'object',
      properties: {
        workspace: { type: 'string', description: 'Optional workspace root directory.' },
      },
      additionalProperties: false,
    },
    annotations: TOOL_ANNOTATIONS.app_get_state,
    _meta: appOnlyMeta,
  },
  {
    name: 'app_select_target',
    description: 'Persist active serial and/or package target from the UI panel.',
    inputSchema: {
      type: 'object',
      properties: {
        serial: { type: 'string', description: 'Selected ADB serial.' },
        package: { type: 'string', description: 'Selected Android applicationId.' },
        workspace: { type: 'string', description: 'Optional workspace root directory.' },
      },
      additionalProperties: false,
    },
    annotations: TOOL_ANNOTATIONS.app_select_target,
    _meta: appOnlyMeta,
  },
  {
    name: 'app_get_ui_tree',
    description: 'Capture structured UI hierarchy nodes and bounded text projection for the UI panel overlay.',
    inputSchema: {
      type: 'object',
      properties: {
        serial: { type: 'string', description: 'Target ADB serial.' },
        package: { type: 'string', description: 'Target Android applicationId.' },
        filter: { type: 'string', description: 'Optional regex filter for summary lines.' },
      },
      additionalProperties: false,
    },
    annotations: TOOL_ANNOTATIONS.app_get_ui_tree,
    _meta: appOnlyMeta,
  },
  {
    name: 'app_device_action',
    description: 'Execute a human-initiated device action directly from the interactive UI panel.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'launch',
            'stop',
            'deploy',
            'tap',
            'swipe',
            'key',
            'text',
            'screenshot',
            'clear_logcat',
            'record_start',
            'record_stop',
            'set_screen',
            'set_connectivity',
          ],
          description: 'Action to execute on the selected device.',
        },
        serial: { type: 'string', description: 'Target ADB serial.' },
        package: { type: 'string', description: 'Target Android applicationId.' },
        workspace: { type: 'string', description: 'Optional workspace root directory.' },
        x: { type: 'number', description: 'X coordinate in device pixels.' },
        y: { type: 'number', description: 'Y coordinate in device pixels.' },
        x2: { type: 'number', description: 'Swipe end X coordinate in device pixels.' },
        y2: { type: 'number', description: 'Swipe end Y coordinate in device pixels.' },
        durationMs: { type: 'number', description: 'Swipe duration in ms (1-10000).' },
        key: { type: 'string', description: 'Key name (e.g. BACK, HOME, APP_SWITCH, POWER, DEL, ENTER).' },
        text: { type: 'string', description: 'Text to type into the focused field on the device (1-500 chars).' },
        screen: { type: 'object', additionalProperties: true, description: 'Parameters for set_screen.' },
        connectivity: { type: 'object', additionalProperties: true, description: 'Parameters for set_connectivity.' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    annotations: TOOL_ANNOTATIONS.app_device_action,
    _meta: appOnlyMeta,
  },
  {
    name: 'app_screen_frame',
    description: 'Fallback PNG frame polling endpoint when WebSocket streaming is blocked.',
    inputSchema: {
      type: 'object',
      properties: {
        serial: { type: 'string', description: 'Target ADB serial.' },
      },
      additionalProperties: false,
    },
    annotations: TOOL_ANNOTATIONS.app_screen_frame,
    _meta: appOnlyMeta,
  },
  {
    name: 'app_logcat_poll',
    description: 'Fallback logcat polling endpoint when WebSocket streaming is blocked.',
    inputSchema: {
      type: 'object',
      properties: {
        serial: { type: 'string', description: 'Target ADB serial.' },
        package: { type: 'string', description: 'Optional Android applicationId.' },
        lines: { type: 'number', description: 'Max lines to return (1-500).' },
        level: { type: 'string', enum: ['V', 'D', 'I', 'W', 'E', 'F'], description: 'Minimum log priority.' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Logcat filterspecs.' },
      },
      additionalProperties: false,
    },
    annotations: TOOL_ANNOTATIONS.app_logcat_poll,
    _meta: appOnlyMeta,
  },
  {
    name: 'app_save_annotated_screenshot',
    description: 'Save a client-annotated PNG screenshot to a private temporary directory and return its local path.',
    inputSchema: {
      type: 'object',
      properties: {
        pngBase64: { type: 'string', description: 'Base64-encoded PNG image (or data URL).' },
        serial: { type: 'string', description: 'Optional target ADB serial.' },
      },
      required: ['pngBase64'],
      additionalProperties: false,
    },
    annotations: TOOL_ANNOTATIONS.app_save_annotated_screenshot,
    _meta: appOnlyMeta,
  },
];

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (typeof timer.unref === 'function') timer.unref();
  });
}

function defaultExecRaw(): ExecRawBinary {
  return async (argv, options) => {
    const proc = Bun.spawn(argv, { stdin: 'ignore', stdout: 'pipe', stderr: 'pipe' });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          try { proc.kill('SIGKILL'); } catch { /* exited */ }
          reject(new Error(`Command timed out after ${options.timeoutMs}ms`));
        }, options.timeoutMs);
        if (typeof timer.unref === 'function') timer.unref();
      });
      const readAll = async () => {
        const [exitCode, stdoutBuf, stderrBuf] = await Promise.all([
          proc.exited,
          new Response(proc.stdout).arrayBuffer(),
          new Response(proc.stderr).text(),
        ]);
        if (timedOut) throw new Error(`Command timed out after ${options.timeoutMs}ms`);
        return {
          ok: exitCode === 0,
          stdout: new Uint8Array(stdoutBuf),
          stderr: stderrBuf,
        };
      };
      return await Promise.race([readAll(), timeoutPromise]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}

function tagsOf(input: ToolInput): string[] {
  const list = Array.isArray(input.tags)
    ? input.tags.filter((tag): tag is string => typeof tag === 'string' && tag.length > 0)
    : [];
  const single = typeof input.tag === 'string' ? input.tag.trim() : '';
  if (single) {
    if (single.length > 80 || !/^[A-Za-z0-9_.-]+$/.test(single)) {
      throw new Error('Logcat tag must be 1 to 80 alphanumeric, dot, hyphen, or underscore characters.');
    }
    list.push(`${single}:V`);
  }
  validateFilterspecs(list);
  return list;
}

function toToolResult(payload: unknown): {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
} {
  const isError =
    typeof payload === 'object' &&
    payload !== null &&
    !Array.isArray(payload) &&
    (payload as { ok?: unknown }).ok === false;
  const serialized = redact(JSON.stringify(payload));
  return {
    content: [{ type: 'text', text: serialized }],
    ...(isError ? { isError: true } : {}),
  };
}

function validateSerialFormat(raw: string): string {
  const trimmed = raw.trim();
  if (!SERIAL_PATTERN.test(trimmed)) {
    throw new Error('Invalid ADB serial format.');
  }
  return trimmed;
}

function validateCoord(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 16384) {
    throw new Error(`${field} must be an integer between 0 and 16384.`);
  }
  return value;
}

function parseRecordingSerialMap(raw: string): Record<string, { serial?: string }> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, { serial?: string }>)
      : {};
  } catch {
    return {};
  }
}

function resolveStopSerial(raw: string, handle: string | undefined): string | undefined {
  const map = parseRecordingSerialMap(raw);
  if (handle && map[handle]?.serial) return map[handle].serial;
  const entries = Object.values(map);
  if (entries.length === 1 && entries[0]?.serial) return entries[0].serial;
  return undefined;
}

function hasAnyRecording(raw: string, serial?: string): boolean {
  const map = parseRecordingSerialMap(raw);
  const values = Object.values(map);
  if (!serial) return values.length > 0;
  return values.some((entry) => entry?.serial === serial);
}

/**
 * Creates the full MCP tool registry (35 agent-visible tools + 7 app-only UI tools)
 * with dependency injection for unit and integration testing.
 */
export function createAdbToolRegistry(deps: AdbToolRegistryDeps) {
  const { config, workspaceResolver, wsServer } = deps;
  const processRun = deps.processRun ?? createBunProcessRun();
  const logcatSpawn = deps.logcatSpawn ?? createBunLogcatSpawn();
  const execRaw = deps.execRaw ?? defaultExecRaw();
  const bunFs = deps.bunFs ?? createBunFs();
  const jsonStore = deps.jsonStore ?? createJsonStore(config.dataDir);
  const state = deps.memoryState ?? createMemoryState();
  const sleep = deps.sleep ?? defaultSleep;
  const sleepBudgetMs = deps.sleepBudgetMs ?? 8000;
  const followCapture = createLogcatFollowController();
  const trackedCaptureDirs = new Set<string>();
  let cleanedUp = false;

  const uiApproval = state.slot('uiInputApproved');
  const pullApproval = state.slot('pullApproved');
  const deviceRestoreStore = state.slot('deviceRestore');
  const recordingStore = state.slot('recordings');
  const recordApproval = state.slot('recordApproved');
  const scrcpyStore = state.slot('scrcpyRecordings');
  const scrcpyApproval = state.slot('scrcpyApproved');
  const demoModeStore = state.slot('demoMode');

  const ask: ElicitFn = async (question, options) => {
    if (config.skipInternalConfirm) {
      return options[0] ?? 'Yes';
    }
    if (deps.ask) {
      return deps.ask(question, options);
    }
    return options[0] ?? 'Yes';
  };
  const autoApproveAsk: ElicitFn = async (_q, options) => options[0] ?? 'Yes';

  const runDiag = (argv: string[], target: string) =>
    runAdbDiagnostic(argv, target, {
      adbPath: config.adbPath,
      outputMaxChars: config.outputMaxChars,
      processRun,
    });

  const wideRun = (argv: string[], target: string) =>
    runAdbDiagnostic(argv, target, {
      adbPath: config.adbPath,
      outputMaxChars: 4 * 1024 * 1024,
      processRun,
    });

  const uiRun = (serial: string) => (argv: string[], timeoutMs: number) =>
    runAdb(argv, serial, {
      adbPath: config.adbPath,
      timeoutMs,
      processRun,
      outputMaxChars: 4 * 1024 * 1024,
    });

  const listDevices = () => listAndroidDevices({ adbPath: config.adbPath, processRun });

  const targetApi = (workspace: string | null): TargetsModApi => ({
    fs: {
      list: (p) => bunFs.list(p),
      stat: (p, opts) => bunFs.stat(p, opts),
      read: (p) => bunFs.read(p),
    },
    session: {
      repo: () => (workspace ? { root: workspace } : null),
      cwd: () => workspace ?? '',
    },
    store: {
      get: (k) => jsonStore.get(k),
      set: (k, v) => jsonStore.set(k, v),
    },
  });

  async function storedTargets(workspace: string | null): Promise<StoredTargets> {
    try {
      const key = await storeKeyForWorkspace(workspace, bunFs.stat);
      return (await jsonStore.get<StoredTargets>(key)) ?? {};
    } catch {
      return {};
    }
  }

  async function persistTargets(workspace: string | null, next: StoredTargets): Promise<void> {
    const key = await storeKeyForWorkspace(workspace, bunFs.stat);
    const existing = (await jsonStore.get<StoredTargets>(key)) ?? {};
    await jsonStore.set<StoredTargets>(key, { ...existing, ...next });
  }

  async function pendingSerial(input: ToolInput, workspace: string | null): Promise<string> {
    const explicit = typeof input.serial === 'string' ? input.serial.trim() : '';
    const selected = (await state.get('serial')) ?? '';
    const persisted = await storedTargets(workspace);
    const serial = explicit || selected || persisted.serial || config.defaultSerial;
    if (!serial) {
      throw new Error('No serial to wait for. Pass serial or select a device in the Android ADB panel.');
    }
    return validateSerialFormat(serial);
  }

  async function resolveSerial(input: ToolInput, workspace: string | null): Promise<string> {
    const explicit = typeof input.serial === 'string' ? input.serial.trim() : '';
    const selected = (await state.get('serial')) ?? '';
    const persisted = await storedTargets(workspace);
    const devices = await listDevices();
    const available = devices.filter((device) => device.state === 'device');
    const preferred = explicit || selected || persisted.serial || config.defaultSerial;
    if (preferred) {
      const validPreferred = validateSerialFormat(preferred);
      if (!available.some((device) => device.serial === validPreferred)) {
        throw new Error(
          `Serial "${validPreferred}" is missing or unavailable. Authorized devices: ${available.map((d) => d.serial).join(', ') || 'none'}. adb_wait_device waits for it to return.`,
        );
      }
      await state.set('serial', validPreferred);
      return validPreferred;
    }
    const choice = chooseDevice(devices, '', '');
    if (choice.selected) {
      await state.set('serial', choice.selected.serial);
      return choice.selected.serial;
    }
    throw new Error(
      choice.reason === 'multiple-devices'
        ? `Multiple authorized devices found. Pass serial from: ${available.map((d) => d.serial).join(', ')}.`
        : `No authorized ADB device found. Detected states: ${devices.map((d) => `${d.serial} (${d.state})`).join(', ') || 'none'}.`,
    );
  }

  async function resolvePackage(input: ToolInput, workspace: string | null): Promise<string> {
    const explicit = typeof input.package === 'string' ? input.package.trim() : '';
    const selected = (await state.get('package')) ?? '';
    const persisted = await storedTargets(workspace);
    const candidate = explicit || selected || persisted.package || '';
    if (candidate) {
      const valid = requirePackage({ package: candidate }, '');
      await state.set('package', valid);
      return valid;
    }
    if (!workspace) {
      if (config.appIdOverride) {
        const valid = requirePackage({ package: config.appIdOverride }, '');
        await state.set('package', valid);
        return valid;
      }
      throw new Error(
        'No workspace is active and no package is selected. Pass package or select an installed app in the Android ADB panel.',
      );
    }
    const variants = await resolveCurrentRepoVariants(config.appIdOverride, targetApi(workspace));
    if ('unresolved' in variants) {
      throw new Error(`ApplicationId unresolved (${variants.reason}). Pass package or configure ADB_APP_ID_OVERRIDE.`);
    }
    const packages = [...new Set(variants.map((variant) => variant.applicationId))];
    if (packages.length === 1) {
      await state.set('package', packages[0]);
      return packages[0];
    }
    throw new Error(`Multiple applicationIds detected. Pass package from: ${packages.join(', ')}.`);
  }

  function trackCapturePath(filePath: string | undefined): void {
    if (filePath && filePath.startsWith('/')) {
      const dir = dirname(filePath);
      if (dir.includes('android-adb-')) {
        trackedCaptureDirs.add(dir);
      }
    }
  }

  async function startFollow(serial: string, packageName: string, filterspecs: string[]) {
    const app = await inspectAndroidApp({ serial, package: packageName }, runDiag, serial, packageName);
    if (!app.pid) {
      throw new Error(`No active process for ${packageName}; launch the app before starting logcat follow.`);
    }
    const device = await inspectAndroidDevice({ serial }, runDiag, serial);
    const stream = await followCapture.start(
      (onLine) =>
        startLogcatStream(serial, packageName, Number(device.sdk), {
          adbPath: config.adbPath,
          spawn: logcatSpawn,
          getPid: async () => {
            const result = await runDiag(['shell', 'pidof', packageName], serial);
            if (!result.ok) return null;
            return result.stdout.trim().split(/\s+/)[0] || null;
          },
          onLine,
        }),
      filterspecTags(filterspecs),
    );
    if (!stream.argv.length) {
      await followCapture.stop();
      throw new Error(`No active PID for ${packageName}.`);
    }
    void (async () => {
      while (followCapture.stream === stream && !stream.closed) {
        if (await stream.readNext()) continue;
        if (followCapture.stream !== stream || stream.closed) break;
        await sleep(1000);
        await stream.refreshPid();
      }
    })().catch(() => {});
    return {
      ok: true,
      active: true,
      serial,
      package: packageName,
      ...(filterspecs.length ? { tags: filterspecs } : {}),
      message: 'Continuous logcat capture started. Read lines with action=read, then stop with action=stop.',
    };
  }

  function makeScreenrecordDeps(askFn: ElicitFn) {
    return {
      run: runDiag,
      runLong: (argv: string[], target: string, timeoutMs: number) =>
        runAdb(argv, target, { adbPath: config.adbPath, timeoutMs, processRun }),
      focusRun: wideRun,
      processRun,
      adbPath: config.adbPath,
      ask: askFn,
      approval: recordApproval,
      recordings: recordingStore,
      sleep,
    };
  }

  function makeScrcpyDeps(askFn: ElicitFn) {
    return {
      run: runDiag,
      focusRun: wideRun,
      processRun,
      adbPath: config.adbPath,
      ask: askFn,
      approval: scrcpyApproval,
      recordings: scrcpyStore,
      sleep,
    };
  }

  async function hasAnyActiveRecording(serial: string): Promise<boolean> {
    return (
      hasAnyRecording(await recordingStore.get(), serial) ||
      hasAnyRecording(await scrcpyStore.get(), serial)
    );
  }

  async function resumeIfNoActiveRecording(serial: string): Promise<void> {
    if (!(await hasAnyActiveRecording(serial))) {
      await wsServer?.resumeAfterRecording(serial);
    }
  }

  function makeControlDeps(workspace: string | null, askFn: ElicitFn) {
    return {
      run: runDiag,
      repoPath: () => {
        if (!workspace) {
          throw new Error(
            'No workspace root is active. Pass workspace explicitly to resolve and contain APK paths.',
          );
        }
        return workspace;
      },
      stat: (filePath: string, options: { resolve: true }) => bunFs.stat(filePath, options),
      ask: askFn,
      runInstall: (filePath: string, target: string, testOnly = false) =>
        testOnly
          ? runAdb(['install', '-r', '-t', filePath], target, {
              adbPath: config.adbPath,
              timeoutMs: 120_000,
              processRun,
            })
          : runAdbInstall(filePath, target, { adbPath: config.adbPath, processRun }),
    };
  }

  async function runDirectScreenshot(serial: string): Promise<{ ok: true; serial: string; path: string; bytes: number } | { ok: false; serial: string; message: string }> {
    const script =
      'umask 077; dir=${TMPDIR:-/tmp}; case "$dir" in /*) ;; *) dir=/tmp ;; esac; dir=$(mktemp -d "$dir/android-adb-XXXXXX") || exit 1; path="$dir/screen.png"; "$1" -s "$2" exec-out screencap -p > "$path" || { rm -rf -- "$dir"; exit 1; }; bytes=$(wc -c < "$path") || { rm -rf -- "$dir"; exit 1; }; if [ "$bytes" -gt 8388608 ]; then rm -rf -- "$dir"; exit 2; fi; printf "%s\\n%s\\n" "$path" "$bytes"';
    const output = await processRun(
      ['sh', '-c', script, 'android-adb-panel-capture', config.adbPath, serial],
      { timeoutMs: 15_000 },
    );
    if ((output.exitCode ?? output.code) !== 0 || output.isStdoutTruncated) {
      return { ok: false, serial, message: 'Screen capture failed or output was truncated.' };
    }
    const [filePath = '', bytesText = ''] = (output.stdout ?? '').split(/\r?\n/);
    const bytes = Number(bytesText);
    if (!filePath.startsWith('/') || !Number.isSafeInteger(bytes) || bytes < 8 || bytes > 8 * 1024 * 1024) {
      return { ok: false, serial, message: 'PNG capture missing, invalid, or larger than 8 MiB.' };
    }
    trackCapturePath(filePath);
    return { ok: true, serial, path: filePath, bytes };
  }

  async function runAgentTool(name: string, input: ToolInput): Promise<unknown> {
    const explicitWorkspace = typeof input.workspace === 'string' ? input.workspace : undefined;
    const workspace = await workspaceResolver.resolve(explicitWorkspace);

    if (name === 'adb_open_panel') {
      const tab =
        input.tab === 'screen' || input.tab === 'logs' || input.tab === 'devices'
          ? input.tab
          : 'devices';
      let devices: Awaited<ReturnType<typeof listDevices>> = [];
      try {
        devices = await listDevices();
      } catch {
        devices = [];
      }
      const persisted = await storedTargets(workspace);
      const explicitSerial = typeof input.serial === 'string' && input.serial.trim()
        ? validateSerialFormat(input.serial)
        : '';
      const explicitPkg = typeof input.package === 'string' && input.package.trim()
        ? requirePackage({ package: input.package }, '')
        : '';
      if (explicitSerial) await state.set('serial', explicitSerial);
      if (explicitPkg) await state.set('package', explicitPkg);

      const selectedSerial =
        explicitSerial ||
        (await state.get('serial')) ||
        persisted.serial ||
        chooseDevice(devices, config.defaultSerial, '').selected?.serial ||
        null;
      const selectedPkg =
        explicitPkg || (await state.get('package')) || persisted.package || config.appIdOverride || null;

      return {
        ok: true,
        tab,
        serial: selectedSerial,
        package: selectedPkg,
        devicesCount: devices.length,
        workspace,
      };
    }

    if (name === 'adb_list_devices') {
      const devices = await listDevices();
      return devices.length
        ? devices
        : {
            devices: [],
            message:
              'No devices listed by adb: check the USB cable, USB debugging mode, and authorization prompt on the device screen. adb_wait_device waits for it to appear.',
          };
    }

    if (name === 'adb_logcat_follow') {
      const action = String(input.action ?? '');
      if (action === 'read') return { ok: true, ...followCapture.read(Number(input.lines ?? 100)) };
      if (action === 'stop') return { ok: true, ...(await followCapture.stop()) };
      if (action !== 'start') throw new Error('action must be start, read, or stop.');
      const serial = await resolveSerial(input, workspace);
      const packageName = await resolvePackage(input, workspace);
      return startFollow(serial, packageName, tagsOf(input));
    }

    if (name === 'adb_wait_device') {
      const serial = await pendingSerial(input, workspace);
      return runDeviceStateTool(name, input, serial, {
        run: runDiag,
        ask,
        sleep,
        sleepBudgetMs,
        listDevices,
      });
    }

    if (name === 'adb_screenrecord_stop') {
      const handle = typeof input.handle === 'string' ? input.handle : undefined;
      const storedSerial = resolveStopSerial(await recordingStore.get(), handle);
      const serial = storedSerial ?? (await resolveSerial(input, workspace));
      try {
        return await runScreenrecord(name, input, serial, '', makeScreenrecordDeps(ask));
      } finally {
        await resumeIfNoActiveRecording(serial);
      }
    }

    if (name === 'adb_scrcpy_record_stop') {
      const handle = typeof input.handle === 'string' ? input.handle : undefined;
      const storedSerial = resolveStopSerial(await scrcpyStore.get(), handle);
      const serial = storedSerial ?? (await resolveSerial(input, workspace));
      try {
        return await runScrcpy(name, input, serial, '', makeScrcpyDeps(ask));
      } finally {
        await resumeIfNoActiveRecording(serial);
      }
    }

    const serial = await resolveSerial(input, workspace);

    if (name === 'adb_inspect_device') return inspectAndroidDevice({ serial }, runDiag, serial);
    if (name === 'adb_clear_logcat') return clearLogcat(serial, ask, runDiag);
    if (DEVICE_STATE_TOOLS.has(name)) {
      return runDeviceStateTool(name, input, serial, {
        run: wideRun,
        ask,
        sleep,
        restore: deviceRestoreStore,
      });
    }
    if (name === 'adb_demo_mode') {
      return runDemoMode(input as Parameters<typeof runDemoMode>[0], serial, {
        run: runDiag,
        ask,
        store: demoModeStore,
      });
    }

    if (name === 'adb_install_apk') {
      if (!workspace) {
        return {
          tool: 'adb_install_apk',
          ok: false,
          serial,
          message:
            'No workspace root is active. Pass the workspace argument to resolve APK paths and enforce repository containment.',
        };
      }
      const pkg = typeof input.package === 'string' ? input.package : '';
      return installApk(
        {
          serial,
          package: pkg,
          path: String(input.path ?? ''),
          ...(typeof input.allowTestOnly === 'boolean' ? { allowTestOnly: input.allowTestOnly } : {}),
          workspace,
        },
        makeControlDeps(workspace, ask),
      );
    }

    const packageName = await resolvePackage(input, workspace);

    if (name === 'adb_inspect_app') {
      return inspectAndroidApp({ serial, package: packageName }, runDiag, serial, packageName);
    }
    if (name === 'adb_logcat') {
      return snapshotLogcat(
        serial,
        packageName,
        Number(input.lines ?? config.logcatLines),
        wideRun,
        config.logcatLines,
        config.outputMaxChars,
        String(input.level ?? 'V') as LogLevel,
        '',
        tagsOf(input),
        input.pidFilter !== false,
      );
    }
    if (name === 'adb_logcat_wait') {
      return logcatWait(
        serial,
        packageName,
        String(input.pattern ?? ''),
        {
          timeoutMs: Number(input.timeoutMs) || undefined,
          intervalMs: Number(input.intervalMs) || undefined,
          level: String(input.level ?? 'V') as LogLevel,
          filterspecs: tagsOf(input),
          pidFilter: input.pidFilter !== false,
          outputMaxChars: config.outputMaxChars,
          sleepBudgetMs,
        },
        wideRun,
        sleep,
      );
    }
    if (name === 'adb_get_ui_tree') {
      return getUiTree(
        serial,
        packageName,
        config.outputMaxChars,
        uiRun(serial),
        typeof input.filter === 'string' ? input.filter : '',
      );
    }

    if (SCREENRECORD_TOOLS.has(name)) {
      await wsServer?.pauseForRecording(serial);
      if (name === 'adb_screenrecord') {
        try {
          return await runScreenrecord(name, input, serial, packageName, makeScreenrecordDeps(ask));
        } finally {
          await resumeIfNoActiveRecording(serial);
        }
      }
      try {
        const res = await runScreenrecord(name, input, serial, packageName, makeScreenrecordDeps(ask));
        if (!res.ok) {
          await resumeIfNoActiveRecording(serial);
        }
        return res;
      } catch (err) {
        await resumeIfNoActiveRecording(serial);
        throw err;
      }
    }

    if (SCRCPY_TOOLS.has(name)) {
      await wsServer?.pauseForRecording(serial);
      if (name === 'adb_scrcpy_record') {
        try {
          return await runScrcpy(name, input, serial, packageName, makeScrcpyDeps(ask));
        } finally {
          await resumeIfNoActiveRecording(serial);
        }
      }
      try {
        const res = await runScrcpy(name, input, serial, packageName, makeScrcpyDeps(ask));
        if (!res.ok) {
          await resumeIfNoActiveRecording(serial);
        }
        return res;
      } catch (err) {
        await resumeIfNoActiveRecording(serial);
        throw err;
      }
    }

    if (UI_ACTION_TOOLS.has(name)) {
      return runUiAction(name, input, serial, packageName, {
        run: runDiag,
        uiRun: uiRun(serial),
        ask,
        approval: uiApproval,
        sleep,
        outputMaxChars: config.outputMaxChars,
        sleepBudgetMs,
      });
    }

    if (APP_FILE_TOOLS.has(name)) {
      return runAppFileTool(name, input, serial, packageName, {
        run: wideRun,
        processRun,
        ask,
        approval: pullApproval,
        adbPath: config.adbPath,
        outputMaxChars: config.outputMaxChars,
      });
    }

    const controlDeps = makeControlDeps(workspace, ask);
    if (name === 'adb_launch_app') return launchApp({ serial, package: packageName }, controlDeps);
    if (name === 'adb_stop_app') return stopApp({ serial, package: packageName }, controlDeps);

    if (name === 'adb_deploy') {
      if (!workspace) {
        return {
          tool: 'adb_deploy',
          ok: false,
          serial,
          package: packageName,
          message:
            'No workspace root is active. Pass the workspace argument to locate and install debug APKs.',
        };
      }
      return runDeploy(input, serial, packageName, {
        targets: targetApi(workspace),
        repoRoot: async () => workspace,
        ask,
        install: (apk) => installApk({ serial, package: packageName, path: apk }, controlDeps),
        clearLogcat: async () => {
          const result = await runDiag(['logcat', '-c'], serial);
          return { ok: result.ok, message: result.ok ? undefined : (result.error ?? result.stderr) };
        },
        launch: () => launchApp({ serial, package: packageName }, controlDeps),
        waitForPid: async () => {
          let slept = 0;
          while (true) {
            const pid = await runDiag(['shell', 'pidof', packageName], serial);
            if (pid.ok && pid.stdout.trim()) return true;
            if (slept + 500 > Math.min(5000, sleepBudgetMs)) return false;
            await sleep(500);
            slept += 500;
          }
        },
        follow: async (tags) => {
          try {
            await startFollow(serial, packageName, tags);
            return { ok: true };
          } catch (error) {
            return { ok: false, message: error instanceof Error ? error.message : String(error) };
          }
        },
      });
    }

    if (INTERACTION_TOOLS.has(name)) {
      const result = await runInteraction(
        name,
        input as Parameters<typeof runInteraction>[1],
        serial,
        packageName,
        {
          run: runDiag,
          focusRun: wideRun,
          processRun,
          ask,
          approval: uiApproval,
          outputMaxChars: config.outputMaxChars,
          adbPath: config.adbPath,
        },
      );
      if (name === 'adb_capture_screen' && result.path) {
        trackCapturePath(result.path);
      }
      return result;
    }

    throw new Error(`Unknown Android ADB tool: ${name}`);
  }

  async function runAppTool(name: string, input: ToolInput): Promise<unknown> {
    const explicitWorkspace = typeof input.workspace === 'string' ? input.workspace : undefined;
    const workspace = await workspaceResolver.resolve(explicitWorkspace);

    if (name === 'app_get_state') {
      let devices: Awaited<ReturnType<typeof listDevices>> = [];
      try {
        devices = await listDevices();
      } catch {
        devices = [];
      }
      const persisted = await storedTargets(workspace);
      const sessionSerial = (await state.get('serial')) ?? '';
      const sessionPackage = (await state.get('package')) ?? '';

      const available = devices.filter((d) => d.state === 'device');
      const preferredSerial = sessionSerial || persisted.serial || config.defaultSerial;
      let activeSerial: string | null = null;
      if (preferredSerial && available.some((d) => d.serial === preferredSerial)) {
        activeSerial = preferredSerial;
      } else {
        activeSerial = chooseDevice(devices, config.defaultSerial, persisted.serial ?? '').selected?.serial ?? null;
      }

      let variants: Array<{ name: string; applicationId: string }> = [];
      let installedPackages: string[] = [];

      if (workspace) {
        const resolvedVariants = await resolveCurrentRepoVariants(config.appIdOverride, targetApi(workspace));
        if (Array.isArray(resolvedVariants)) {
          variants = resolvedVariants;
        }
      } else if (activeSerial) {
        const pm = await runDiag(['shell', 'pm', 'list', 'packages', '-3'], activeSerial);
        if (pm.ok) {
          installedPackages = parseInstalledPackages(pm.stdout);
        }
      }

      const uniqueVariantApps = [...new Set(variants.map((v) => v.applicationId))];
      const activePackage =
        sessionPackage ||
        persisted.package ||
        (uniqueVariantApps.length === 1 ? uniqueVariantApps[0] : '') ||
        config.appIdOverride ||
        null;

      const recordingActive =
        hasAnyRecording(await recordingStore.get(), activeSerial ?? undefined) ||
        hasAnyRecording(await scrcpyStore.get(), activeSerial ?? undefined);

      let displaySize: { width: number; height: number } | null = null;
      if (activeSerial) {
        try {
          const wmRes = await runDiag(['shell', 'wm', 'size'], activeSerial);
          if (wmRes.ok) {
            const overrideMatch = /Override size:\s*(\d+)x(\d+)/i.exec(wmRes.stdout);
            const physicalMatch = /Physical size:\s*(\d+)x(\d+)/i.exec(wmRes.stdout);
            const chosen = overrideMatch ?? physicalMatch;
            if (chosen) {
              const w = Number.parseInt(chosen[1], 10);
              const h = Number.parseInt(chosen[2], 10);
              if (w > 0 && h > 0) {
                displaySize = { width: w, height: h };
              }
            }
          }
        } catch {
          displaySize = null;
        }
      }

      return {
        ok: true,
        devices,
        serial: activeSerial,
        package: activePackage,
        displaySize,
        workspace,
        workspaceMode: workspace ? 'workspace' : 'global',
        variants,
        installedPackages,
        recordingActive,
        wsPort: wsServer?.port ?? null,
      };
    }

    if (name === 'app_select_target') {
      const next: StoredTargets = {};
      if (typeof input.serial === 'string' && input.serial.trim()) {
        const validSerial = validateSerialFormat(input.serial);
        await state.set('serial', validSerial);
        next.serial = validSerial;
      }
      if (typeof input.package === 'string' && input.package.trim()) {
        const validPkg = requirePackage({ package: input.package }, '');
        await state.set('package', validPkg);
        next.package = validPkg;
      }
      await persistTargets(workspace, next);
      const finalSerial = next.serial ?? ((await state.get('serial')) || null);
      const finalPkg = next.package ?? ((await state.get('package')) || null);
      if (next.serial) {
        wsServer?.broadcastDeviceState(next.serial, 'selected');
      }
      return {
        ok: true,
        serial: finalSerial,
        package: finalPkg,
        workspace,
      };
    }

    if (name === 'app_get_ui_tree') {
      const serial = await resolveSerial(input, workspace);
      let packageName = '';
      try {
        packageName = await resolvePackage(input, workspace);
      } catch (err) {
        if (workspace) throw err;
        const focusProbe = await wideRun([...FOCUS_ARGV], serial);
        packageName = focusProbe.ok ? focusedPackage(focusProbe.stdout) ?? '' : '';
        if (!packageName) throw err;
      }

      const capture = await captureUiXml(packageName, uiRun(serial));
      if (!capture.ok) {
        return {
          ok: false,
          tool: 'app_get_ui_tree',
          serial,
          package: packageName,
          message: capture.message,
        };
      }
      const nodes = parseUiHierarchy(capture.xml, packageName);
      const dims = parseUiScreenDimensions(capture.xml);
      const filter = typeof input.filter === 'string' ? input.filter : '';
      const projection = projectUiXmlBounded(
        capture.xml,
        filter ? config.outputMaxChars * 4 : config.outputMaxChars,
        packageName,
      );
      let summary = projection.tree;
      let partial = projection.truncated || capture.truncated;
      if (filter) {
        let regex: RegExp;
        try {
          regex = new RegExp(filter, 'i');
        } catch {
          return {
            ok: false,
            tool: 'app_get_ui_tree',
            serial,
            package: packageName,
            message: `Invalid filter: ${filter}`,
          };
        }
        const filtered = summary.split('\n').filter((line) => regex.test(line)).join('\n');
        summary = filtered.slice(0, config.outputMaxChars);
        partial = partial || filtered.length > summary.length;
      }
      return {
        ok: true,
        serial,
        package: packageName,
        ...(dims ? { width: dims.width, height: dims.height } : {}),
        nodes,
        summary,
        partial,
      };
    }

    if (name === 'app_device_action') {
      const action = String(input.action ?? '');
      const serial = await resolveSerial(input, workspace);

      if (action === 'tap') {
        const x = validateCoord(input.x, 'x');
        const y = validateCoord(input.y, 'y');
        const res = await runDiag(['shell', 'input', 'tap', String(x), String(y)], serial);
        if (!res.ok) {
          return {
            ok: false,
            tool: 'app_device_action',
            action,
            serial,
            message: redact(res.stderr || res.error || 'Tap failed.'),
          };
        }
        return { ok: true, action, serial, x, y };
      }

      if (action === 'swipe') {
        const x = validateCoord(input.x, 'x');
        const y = validateCoord(input.y, 'y');
        const x2 = validateCoord(input.x2, 'x2');
        const y2 = validateCoord(input.y2, 'y2');
        let durationMs = 300;
        if (input.durationMs !== undefined) {
          if (
            typeof input.durationMs !== 'number' ||
            !Number.isFinite(input.durationMs) ||
            input.durationMs < 1 ||
            input.durationMs > 10_000
          ) {
            throw new Error('durationMs must be between 1 and 10000.');
          }
          durationMs = Math.round(input.durationMs);
        }
        const res = await runDiag(
          ['shell', 'input', 'swipe', String(x), String(y), String(x2), String(y2), String(durationMs)],
          serial,
        );
        if (!res.ok) {
          return {
            ok: false,
            tool: 'app_device_action',
            action,
            serial,
            message: redact(res.stderr || res.error || 'Swipe failed.'),
          };
        }
        return { ok: true, action, serial, points: [x, y, x2, y2], durationMs };
      }

      if (action === 'key') {
        const rawKey = typeof input.key === 'string' ? input.key.trim().toUpperCase() : '';
        if (!rawKey || !/^[A-Z0-9_]{1,32}$/.test(rawKey)) {
          throw new Error('key must be a valid 1-32 character uppercase key identifier.');
        }
        const code = PANEL_KEY_CODES[rawKey];
        const keyArg = code !== undefined ? String(code) : `KEYCODE_${rawKey}`;
        const res = await runDiag(['shell', 'input', 'keyevent', keyArg], serial);
        if (!res.ok) {
          return {
            ok: false,
            tool: 'app_device_action',
            action,
            serial,
            message: redact(res.stderr || res.error || 'Key event failed.'),
          };
        }
        return { ok: true, action, serial, key: rawKey };
      }

      if (action === 'text') {
        const rawText = typeof input.text === 'string' ? input.text : '';
        if (rawText.length < 1 || rawText.length > 500) {
          throw new Error('text must be between 1 and 500 characters.');
        }
        const quoted = encodeAdbInputText(rawText);
        if (!quoted) {
          return { ok: true, action, serial, skipped: true };
        }
        const res = await runDiag(['shell', 'input', 'text', quoted], serial);
        if (!res.ok) {
          return {
            ok: false,
            tool: 'app_device_action',
            action,
            serial,
            message: redact(res.stderr || res.error || 'Text input failed.'),
          };
        }
        return { ok: true, action, serial, length: rawText.length };
      }

      if (action === 'screenshot') {
        return runDirectScreenshot(serial);
      }

      if (action === 'clear_logcat') {
        return clearLogcat(serial, autoApproveAsk, runDiag);
      }

      if (action === 'set_screen') {
        const screenArgs =
          input.screen && typeof input.screen === 'object' && !Array.isArray(input.screen)
            ? (input.screen as ToolInput)
            : {};
        return runDeviceStateTool('adb_set_screen', screenArgs, serial, {
          run: wideRun,
          ask: autoApproveAsk,
          sleep,
          restore: deviceRestoreStore,
        });
      }

      if (action === 'set_connectivity') {
        const connArgs =
          input.connectivity && typeof input.connectivity === 'object' && !Array.isArray(input.connectivity)
            ? (input.connectivity as ToolInput)
            : {};
        return runDeviceStateTool('adb_set_connectivity', connArgs, serial, {
          run: wideRun,
          ask: autoApproveAsk,
          sleep,
          restore: deviceRestoreStore,
        });
      }

      if (action === 'record_start') {
        let pkg = '';
        try {
          pkg = await resolvePackage(input, workspace);
        } catch {
          const focusProbe = await wideRun([...FOCUS_ARGV], serial);
          pkg = (focusProbe.ok ? focusedPackage(focusProbe.stdout) : null) || 'com.android.systemui';
        }
        await wsServer?.pauseForRecording(serial);
        try {
          const res = await runScrcpy(
            'adb_scrcpy_record_start',
            { ...input, allowSystemUi: true },
            serial,
            pkg,
            makeScrcpyDeps(autoApproveAsk),
          );
          if (!res.ok) {
            await resumeIfNoActiveRecording(serial);
          }
          return res;
        } catch (err) {
          await resumeIfNoActiveRecording(serial);
          throw err;
        }
      }

      if (action === 'record_stop') {
        try {
          if (hasAnyRecording(await scrcpyStore.get(), serial)) {
            return await runScrcpy(
              'adb_scrcpy_record_stop',
              {},
              serial,
              '',
              makeScrcpyDeps(autoApproveAsk),
            );
          }
          if (hasAnyRecording(await recordingStore.get(), serial)) {
            return await runScreenrecord(
              'adb_screenrecord_stop',
              {},
              serial,
              '',
              makeScreenrecordDeps(autoApproveAsk),
            );
          }
          return {
            ok: false,
            tool: 'app_device_action',
            action,
            serial,
            message: 'No active recording found on this device.',
          };
        } finally {
          await resumeIfNoActiveRecording(serial);
        }
      }

      const packageName = await resolvePackage(input, workspace);
      const controlDeps = makeControlDeps(workspace, autoApproveAsk);
      if (action === 'launch') return launchApp({ serial, package: packageName }, controlDeps);
      if (action === 'stop') return stopApp({ serial, package: packageName }, controlDeps);
      if (action === 'deploy') {
        if (!workspace) {
          return {
            ok: false,
            tool: 'app_device_action',
            action,
            serial,
            package: packageName,
            message: 'No workspace root is active. Deploy requires a workspace with built APKs.',
          };
        }
        return runDeploy(input, serial, packageName, {
          targets: targetApi(workspace),
          repoRoot: async () => workspace,
          ask: autoApproveAsk,
          install: (apk) => installApk({ serial, package: packageName, path: apk }, controlDeps),
          clearLogcat: async () => {
            const result = await runDiag(['logcat', '-c'], serial);
            return { ok: result.ok, message: result.ok ? undefined : (result.error ?? result.stderr) };
          },
          launch: () => launchApp({ serial, package: packageName }, controlDeps),
        });
      }

      throw new Error(`Unsupported panel action: ${action}`);
    }

    if (name === 'app_screen_frame') {
      const serial = await resolveSerial(input, workspace);
      const raw = await execRaw([config.adbPath, '-s', serial, 'exec-out', 'screencap', '-p'], {
        timeoutMs: 10_000,
      });
      if (!raw.ok || raw.stdout.byteLength === 0) {
        return {
          ok: false,
          tool: 'app_screen_frame',
          serial,
          message: redact(raw.stderr || 'Failed to capture PNG screen frame.'),
        };
      }
      const dims = parsePngDimensions(raw.stdout);
      return {
        ok: true,
        mimeType: 'image/png',
        width: dims?.width ?? 0,
        height: dims?.height ?? 0,
        dataBase64: Buffer.from(raw.stdout).toString('base64'),
      };
    }

    if (name === 'app_logcat_poll') {
      const serial = await resolveSerial(input, workspace);
      const boundedLines = Math.max(
        1,
        Math.min(500, Number.isFinite(Number(input.lines)) ? Math.floor(Number(input.lines)) : 100),
      );
      const level = (typeof input.level === 'string' ? input.level : 'V') as LogLevel;
      if (!VALID_LOG_LEVELS.has(level)) {
        throw new Error(`Invalid logcat level: ${String(input.level)}.`);
      }
      const tags = Array.isArray(input.tags)
        ? input.tags.filter((t): t is string => typeof t === 'string' && t.length > 0)
        : [];
      if (tags.length > 0) validateFilterspecs(tags);

      let packageName = '';
      if (typeof input.package === 'string' && input.package.trim()) {
        packageName = requirePackage({ package: input.package }, '');
      } else {
        const sessionPkg = (await state.get('package')) ?? '';
        const persisted = await storedTargets(workspace);
        const candidate = sessionPkg || persisted.package || '';
        if (candidate) packageName = requirePackage({ package: candidate }, '');
      }

      if (packageName) {
        const snap = await snapshotLogcat(
          serial,
          packageName,
          boundedLines,
          wideRun,
          500,
          config.outputMaxChars,
          level,
          '',
          tags,
          true,
        );
        return {
          ok: true,
          serial,
          package: packageName,
          lines: snap.lines ? snap.lines.split('\n').filter(Boolean) : [],
          partial: snap.partial,
        };
      }

      const argv = ['logcat', '-v', 'threadtime', '-d', '-t', String(Math.max(boundedLines, 500))];
      if (tags.length > 0) argv.push('-s', ...tags);
      const raw = await wideRun(argv, serial);
      if (!raw.ok) {
        return {
          ok: false,
          tool: 'app_logcat_poll',
          serial,
          message: redact(raw.error ?? (raw.stderr || 'logcat poll failed')),
        };
      }
      const filtered = raw.stdout
        .split(/\r?\n/)
        .filter((line) => {
          if (!line.trim()) return false;
          if (level === 'V') return true;
          const prio = parseThreadtimePriority(line);
          return prio !== null && PRIORITY_RANK[prio] >= PRIORITY_RANK[level];
        })
        .slice(-boundedLines)
        .map((line) => redact(line));
      return {
        ok: true,
        serial,
        package: null,
        lines: filtered,
        partial: raw.isStdoutTruncated,
      };
    }

    if (name === 'app_save_annotated_screenshot') {
      if (typeof input.serial === 'string' && input.serial.trim()) {
        validateSerialFormat(input.serial);
      }
      const rawBase64 = typeof input.pngBase64 === 'string' ? input.pngBase64.trim() : '';
      if (!rawBase64) {
        return {
          ok: false,
          tool: 'app_save_annotated_screenshot',
          message: 'pngBase64 is required.',
        };
      }
      const stripped = rawBase64.replace(/^data:image\/png;base64,/i, '').replace(/\s+/g, '');
      const MAX_ANNOTATED_BYTES = 8 * 1024 * 1024;
      const maxBase64Chars = Math.ceil((MAX_ANNOTATED_BYTES * 4) / 3) + 4;
      if (stripped.length === 0 || stripped.length > maxBase64Chars) {
        return {
          ok: false,
          tool: 'app_save_annotated_screenshot',
          message: 'Annotated PNG exceeds 8 MiB limit or is empty.',
        };
      }
      if (stripped.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
        return {
          ok: false,
          tool: 'app_save_annotated_screenshot',
          message: 'Invalid base64 PNG payload.',
        };
      }
      const bytes = Buffer.from(stripped, 'base64');
      if (bytes.byteLength < 8 || bytes.byteLength > MAX_ANNOTATED_BYTES) {
        return {
          ok: false,
          tool: 'app_save_annotated_screenshot',
          message: 'Annotated PNG decoded size must be between 8 bytes and 8 MiB.',
        };
      }
      const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
      for (let i = 0; i < PNG_MAGIC.length; i += 1) {
        if (bytes[i] !== PNG_MAGIC[i]) {
          return {
            ok: false,
            tool: 'app_save_annotated_screenshot',
            message: 'Invalid PNG magic header.',
          };
        }
      }
      const dir = await mkdtemp(join(tmpdir(), 'android-adb-annotated-'));
      try {
        await chmod(dir, 0o700);
        const filePath = join(dir, 'annotated.png');
        await writeFile(filePath, bytes, { mode: 0o600 });
        trackedCaptureDirs.add(dir);
        return {
          ok: true,
          path: filePath,
          bytes: bytes.byteLength,
        };
      } catch (err) {
        await rm(dir, { recursive: true, force: true }).catch(() => {});
        throw err;
      }
    }

    throw new Error(`Unknown app tool: ${name}`);
  }

  const coreSchemas = [
    ...diagnosticToolSchemas,
    logcatWaitToolSchema,
    ...controlToolSchemas,
    deployToolSchema,
    ...interactionToolSchemas,
    ...uiActionToolSchemas,
    ...appFileToolSchemas,
    ...deviceStateToolSchemas,
    ...screenrecordToolSchemas,
    ...scrcpyToolSchemas,
  ].map(
    (schema): McpToolDefinition => ({
      name: schema.name,
      description: schema.description,
      inputSchema: schema.inputSchema as McpToolDefinition['inputSchema'],
      annotations: TOOL_ANNOTATIONS[schema.name] ?? {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    }),
  );

  const allTools: McpToolDefinition[] = [openPanelSchema, ...coreSchemas, ...appToolSchemas];
  const appToolNames = new Set(appToolSchemas.map((t) => t.name));

  return {
    listTools(): McpToolDefinition[] {
      return allTools;
    },

    async callTool(name: string, args: unknown) {
      const input: ToolInput =
        args && typeof args === 'object' && !Array.isArray(args) ? (args as ToolInput) : {};
      try {
        const result = appToolNames.has(name)
          ? await runAppTool(name, input)
          : await runAgentTool(name, input);
        return toToolResult(result);
      } catch (error) {
        const message = redact(error instanceof Error ? error.message : String(error));
        const detail = message.slice(0, config.outputMaxChars);
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({ ok: false, tool: name, error: detail }),
            },
          ],
          isError: true,
        };
      }
    },

    async cleanup(): Promise<void> {
      if (cleanedUp) return;
      cleanedUp = true;

      await followCapture.stop().catch(() => {});

      for (const dir of trackedCaptureDirs) {
        await rm(dir, { recursive: true, force: true }).catch(() => {});
      }
      trackedCaptureDirs.clear();

      await restoreAllDeviceState(runDiag, deviceRestoreStore).catch(() => {});
      await cleanupAllRecordings({ run: runDiag, sleep }, recordingStore).catch(() => {});
      await restoreAllDemoMode(runDiag, demoModeStore).catch(() => {});
      await cleanupAllScrcpy({ processRun, sleep }, scrcpyStore).catch(() => {});
    },
  };
}
