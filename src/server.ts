import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
  RootsListChangedNotificationSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { runAdbDiagnostic, setAdbDefaults, type ProcessRun } from './core/adb.ts';
import { encodeAdbInputText } from './core/interactions.ts';
import { KEY_CODES } from './core/ui-actions.ts';
import { createResourceRegistry } from './mcp/resources.ts';
import {
  createAdbToolRegistry,
  type ElicitFn,
  type ExecRawBinary,
} from './mcp/tools.ts';
import { loadConfig, type AdbMcpConfig } from './runtime/config.ts';
import {
  createBunFs,
  createBunLogcatSpawn,
  createBunProcessRun,
  type BunFs,
  type BunLogcatSpawn,
} from './runtime/process.ts';
import {
  createJsonStore,
  createMemoryState,
  type JsonStore,
  type MemoryState,
} from './runtime/store.ts';
import { WorkspaceResolver } from './runtime/workspace.ts';
import {
  createAdbWsServer,
  type AdbWsServer,
  type AdbWsServerDeps,
  type WsInputMessage,
} from './stream/ws-server.ts';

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

export type AdbMcpServerOptions = {
  config?: AdbMcpConfig;
  workspaceResolver?: WorkspaceResolver;
  processRun?: ProcessRun;
  logcatSpawn?: BunLogcatSpawn;
  execRaw?: ExecRawBinary;
  bunFs?: BunFs;
  jsonStore?: JsonStore;
  memoryState?: MemoryState;
  wsDeps?: Omit<AdbWsServerDeps, 'adbPath' | 'scrcpyServerPath' | 'processRun' | 'onInput'> & {
    onInput?: (msg: WsInputMessage) => Promise<void> | void;
  };
  sleep?: (ms: number) => Promise<void>;
  sleepBudgetMs?: number;
  ask?: ElicitFn;
};

export type AdbMcpServerInstance = {
  server: Server;
  wsServer: AdbWsServer;
  registry: ReturnType<typeof createAdbToolRegistry>;
  resources: ReturnType<typeof createResourceRegistry>;
  workspaceResolver: WorkspaceResolver;
  refreshRoots: () => Promise<void>;
  close: () => Promise<void>;
};

/**
 * Instantiates the embedded loopback WebSocket server FIRST, then wires the MCP Server
 * (tools, resources, roots notifications, and elicitation adapter) so `resources/list`
 * and `resources/read` always advertise the live bound WS origin.
 */
export function createAdbMcpServer(options: AdbMcpServerOptions = {}): AdbMcpServerInstance {
  const config = options.config ?? loadConfig();
  setAdbDefaults({ adb_path: config.adbPath, output_max_chars: config.outputMaxChars });

  const processRun = options.processRun ?? createBunProcessRun();
  const logcatSpawn = options.logcatSpawn ?? createBunLogcatSpawn();
  const bunFs = options.bunFs ?? createBunFs();
  const jsonStore = options.jsonStore ?? createJsonStore(config.dataDir);
  const memoryState = options.memoryState ?? createMemoryState();
  const workspaceResolver =
    options.workspaceResolver ?? new WorkspaceResolver({ cliWorkspace: config.workspace });

  const inputQueues = new Map<string, Promise<void>>();

  const executeWsInput = async (msg: WsInputMessage): Promise<void> => {
    if (options.wsDeps?.onInput) {
      await options.wsDeps.onInput(msg);
      return;
    }
    if (msg.action === 'tap') {
      const res = await runAdbDiagnostic(['shell', 'input', 'tap', String(msg.x), String(msg.y)], msg.serial, {
        adbPath: config.adbPath,
        processRun,
      });
      if (!res.ok) throw new Error(res.stderr || res.error || 'Tap failed.');
      return;
    }
    if (msg.action === 'swipe') {
      const res = await runAdbDiagnostic(
        [
          'shell',
          'input',
          'swipe',
          String(msg.x),
          String(msg.y),
          String(msg.x2),
          String(msg.y2),
          String(msg.durationMs ?? 300),
        ],
        msg.serial,
        { adbPath: config.adbPath, processRun },
      );
      if (!res.ok) throw new Error(res.stderr || res.error || 'Swipe failed.');
      return;
    }
    if (msg.action === 'text') {
      const quoted = encodeAdbInputText(msg.text);
      if (!quoted) return;
      const res = await runAdbDiagnostic(['shell', 'input', 'text', quoted], msg.serial, {
        adbPath: config.adbPath,
        processRun,
      });
      if (!res.ok) throw new Error(res.stderr || res.error || 'Text input failed.');
      return;
    }
    const code = PANEL_KEY_CODES[msg.key];
    const keyArg = code !== undefined ? String(code) : `KEYCODE_${msg.key}`;
    const res = await runAdbDiagnostic(['shell', 'input', 'keyevent', keyArg], msg.serial, {
      adbPath: config.adbPath,
      processRun,
    });
    if (!res.ok) throw new Error(res.stderr || res.error || `Key ${msg.key} failed.`);
  };

  const handleWsInput = (msg: WsInputMessage): Promise<void> => {
    const prev = inputQueues.get(msg.serial) ?? Promise.resolve();
    const next = prev.catch(() => {}).then(() => executeWsInput(msg));
    inputQueues.set(msg.serial, next);
    void next.finally(() => {
      if (inputQueues.get(msg.serial) === next) {
        inputQueues.delete(msg.serial);
      }
    });
    return next;
  };

  // Bind WS server BEFORE creating/connecting the MCP server so CSP connectDomains is immediately known.
  const wsServer = createAdbWsServer({
    ...options.wsDeps,
    adbPath: config.adbPath,
    scrcpyServerPath: config.scrcpyServerPath,
    processRun,
    onInput: handleWsInput,
  });

  const server = new Server(
    { name: 'android-adb-mcp', version: '0.1.0' },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    },
  );

  const askAdapter: ElicitFn = async (question, choices) => {
    if (options.ask) {
      return options.ask(question, choices);
    }
    const caps = server.getClientCapabilities();
    if (caps?.elicitation) {
      try {
        const result = await server.elicitInput({
          mode: 'form',
          message: question,
          requestedSchema: {
            type: 'object',
            properties: {
              confirmation: {
                type: 'string',
                title: 'Confirmation',
                enum: choices,
                default: choices[0],
              },
            },
            required: ['confirmation'],
          },
        });
        if (result.action === 'accept') {
          const picked = result.content?.confirmation;
          if (typeof picked === 'string' && choices.includes(picked)) {
            return picked;
          }
          return choices[0] ?? 'Yes';
        }
        return choices.at(-1) ?? 'Cancel';
      } catch {
        // Elicitation unavailable or unsupported; fall back safely for annotated tools.
      }
    }
    return choices[0] ?? 'Yes';
  };

  const registry = createAdbToolRegistry({
    config,
    workspaceResolver,
    wsServer,
    processRun,
    logcatSpawn,
    execRaw: options.execRaw,
    bunFs,
    jsonStore,
    memoryState,
    sleep: options.sleep,
    sleepBudgetMs: options.sleepBudgetMs,
    ask: askAdapter,
  });

  const resources = createResourceRegistry({
    wsServer,
    appHtmlPath: config.appHtmlPath,
  });

  const refreshRoots = async (): Promise<void> => {
    const caps = server.getClientCapabilities();
    if (!caps?.roots) return;
    try {
      const response = await server.listRoots();
      workspaceResolver.setRoots(response.roots.map((root) => root.uri));
    } catch {
      // Client does not support or declined roots/list.
    }
  };

  server.oninitialized = () => {
    void refreshRoots();
  };

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: registry.listTools(),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) =>
    registry.callTool(request.params.name, request.params.arguments ?? {}),
  );

  server.setRequestHandler(ListResourcesRequestSchema, async () => resources.listResources());

  server.setRequestHandler(ReadResourceRequestSchema, async (request) =>
    resources.readResource(request.params.uri),
  );

  server.setNotificationHandler(RootsListChangedNotificationSchema, async () => {
    await refreshRoots();
  });

  let closePromise: Promise<void> | null = null;
  const close = (): Promise<void> => {
    if (closePromise) return closePromise;
    closePromise = (async () => {
      await registry.cleanup().catch(() => {});
      await wsServer.close().catch(() => {});
      await server.close().catch(() => {});
    })();
    return closePromise;
  };

  return {
    server,
    wsServer,
    registry,
    resources,
    workspaceResolver,
    refreshRoots,
    close,
  };
}

async function main(): Promise<void> {
  const app = createAdbMcpServer();
  const transport = new StdioServerTransport();

  let shuttingDown = false;
  const shutdown = async (exitAfter = false): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    await app.close();
    if (exitAfter) {
      process.exit(0);
    }
  };

  transport.onclose = () => {
    void shutdown(true);
  };
  process.on('SIGINT', () => {
    void shutdown(true);
  });
  process.on('SIGTERM', () => {
    void shutdown(true);
  });
  process.stdin.on('end', () => {
    void shutdown(true);
  });
  process.stdin.on('close', () => {
    void shutdown(true);
  });

  await app.server.connect(transport);
}

if (import.meta.main) {
  void main().catch((error) => {
    process.stderr.write(
      `android-adb-mcp failed to start: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(1);
  });
}
