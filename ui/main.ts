import {
  App,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
  type McpUiHostContext,
} from '@modelcontextprotocol/ext-apps';
import { DevicesView } from './devices-view.ts';
import { parseToolResultJson } from './helpers.ts';
import { LogcatView } from './logcat-view.ts';
import { ScreenView } from './screen-view.ts';
import type {
  AdbWsBootstrapConfig,
  AppPanelState,
  PanelTab,
  ServerWsMessage,
} from './types.ts';

declare global {
  interface Window {
    __ADB_WS_CONFIG__?: AdbWsBootstrapConfig;
  }
}

const DEFAULT_STATE: AppPanelState = {
  devices: [],
  serial: null,
  package: null,
  workspace: null,
  workspaceMode: 'global',
  variants: [],
  installedPackages: [],
  recordingActive: false,
  wsPort: null,
};

function isPanelTab(value: unknown): value is PanelTab {
  return value === 'devices' || value === 'screen' || value === 'logs';
}

function applyHostContext(ctx: McpUiHostContext | undefined): void {
  if (!ctx) return;
  if (ctx.theme) {
    applyDocumentTheme(ctx.theme);
  }
  if (ctx.styles?.variables) {
    applyHostStyleVariables(ctx.styles.variables);
  }
  if (ctx.styles?.css?.fonts) {
    applyHostFonts(ctx.styles.css.fonts);
  }
}

function bootstrap(): void {
  const rootEl = document.getElementById('app');
  if (!rootEl) return;

  // Build shell header + tabs + panels
  rootEl.textContent = '';

  const shell = document.createElement('div');
  shell.className = 'app-shell';

  const header = document.createElement('header');
  header.className = 'app-header';

  const brand = document.createElement('div');
  brand.className = 'app-brand';
  const title = document.createElement('span');
  title.className = 'app-title';
  title.textContent = 'Android ADB';
  const targetPill = document.createElement('span');
  targetPill.className = 'target-pill mono';
  targetPill.textContent = 'No device';
  brand.append(title, targetPill);

  const wsBadge = document.createElement('span');
  wsBadge.className = 'badge badge-muted';
  wsBadge.textContent = 'Connecting';
  header.append(brand, wsBadge);

  const tabBar = document.createElement('nav');
  tabBar.className = 'tab-bar';
  tabBar.setAttribute('role', 'tablist');

  const tabDefs: Array<{ id: PanelTab; label: string }> = [
    { id: 'devices', label: 'Devices' },
    { id: 'screen', label: 'Screen' },
    { id: 'logs', label: 'Logs' },
  ];
  const tabButtons = new Map<PanelTab, HTMLButtonElement>();
  for (const def of tabDefs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tab-btn';
    btn.setAttribute('role', 'tab');
    btn.textContent = def.label;
    tabButtons.set(def.id, btn);
    tabBar.appendChild(btn);
  }

  const content = document.createElement('main');
  content.className = 'tab-content';

  const devicesPane = document.createElement('section');
  devicesPane.className = 'tab-pane';
  const screenPane = document.createElement('section');
  screenPane.className = 'tab-pane';
  const logsPane = document.createElement('section');
  logsPane.className = 'tab-pane';

  content.append(devicesPane, screenPane, logsPane);

  const footer = document.createElement('footer');
  footer.className = 'app-footer';
  footer.textContent = 'Ready';

  shell.append(header, tabBar, content, footer);
  rootEl.appendChild(shell);

  // Runtime state
  let panelState: AppPanelState = { ...DEFAULT_STATE };
  let activeTab: PanelTab = 'devices';
  let forcePng = false;
  let pollingMode = false;
  let disposed = false;

  let ws: WebSocket | null = null;
  let wsAttemptFailures = 0;
  let reconnectDelayMs = 500;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  let subscribedScreenKey: string | null = null;
  let subscribedLogcatKey: string | null = null;
  let screenPollTimer: ReturnType<typeof setTimeout> | null = null;
  let logcatPollTimer: ReturnType<typeof setTimeout> | null = null;
  let screenPollBusy = false;
  let logcatPollBusy = false;

  const setFooter = (message: string, isError = false) => {
    footer.textContent = message;
    footer.classList.toggle('is-error', isError);
  };

  const setWsStatusBadge = (label: string, tone: 'ok' | 'warn' | 'muted') => {
    wsBadge.textContent = label;
    wsBadge.className = `badge badge-${tone}`;
  };

  const app = new App({ name: 'android-adb-panel', version: '0.1.0' }, {});

  const callServerTool = async (
    name: string,
    args: Record<string, unknown> = {},
  ): Promise<Record<string, unknown>> => {
    const result = await app.callServerTool({ name, arguments: args });
    const parsed = parseToolResultJson(result);
    if (result.isError && parsed.ok === undefined) {
      return { ok: false, ...parsed };
    }
    return parsed;
  };

  const sendWsJson = (payload: Record<string, unknown>): boolean => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  };

  const devicesView = new DevicesView(devicesPane, {
    callServerTool,
    onRefreshState: async () => {
      await refreshState();
    },
    onSelectTarget: async (target) => {
      const res = await callServerTool('app_select_target', {
        ...target,
        ...(panelState.workspace ? { workspace: panelState.workspace } : {}),
      });
      if (res.ok === false) {
        throw new Error(String(res.message ?? res.error ?? 'Failed to select target.'));
      }
      await refreshState();
    },
    onStatus: (msg, isError) => setFooter(msg, Boolean(isError)),
  });

  const screenView = new ScreenView(
    screenPane,
    { canUpdateModelContext: false, canSendMessage: false },
    {
      callServerTool,
      sendWsInput: (payload) => sendWsJson(payload),
      onAttachToChat: async (text) => {
        await app.updateModelContext({
          content: [{ type: 'text', text }],
        });
      },
      onSendCommentsToAgent: async (text) => {
        const res = await app.sendMessage({
          role: 'user',
          content: [{ type: 'text', text }],
        });
        if (res.isError) {
          throw new Error('Host rejected chat message.');
        }
      },
      onRecordingStateChanged: (active) => {
        panelState = { ...panelState, recordingActive: active };
        reconcileStreams();
      },
      onRequirePngFallback: (reason) => {
        if (!forcePng) {
          forcePng = true;
          setFooter(`Switching to PNG fallback (${reason})`, false);
          reconcileStreams();
        }
      },
      onToggleTransportMode: () => {
        forcePng = !forcePng;
        setFooter(forcePng ? 'Switched to PNG stream mode.' : 'Switched to H.264 stream mode.', false);
        reconcileStreams();
      },
      onStatus: (msg, isError) => setFooter(msg, Boolean(isError)),
    },
  );

  const logcatView = new LogcatView(
    logsPane,
    { canSendMessage: false },
    {
      callServerTool,
      onSendLogsToAgent: async (text) => {
        const res = await app.sendMessage({
          role: 'user',
          content: [{ type: 'text', text }],
        });
        if (res.isError) {
          throw new Error('Host rejected chat message.');
        }
      },
      onFilterChanged: () => {
        reconcileStreams();
      },
      onStatus: (msg, isError) => setFooter(msg, Boolean(isError)),
    },
  );

  const updateHeaderSummary = () => {
    if (panelState.serial) {
      targetPill.textContent = panelState.package
        ? `${panelState.serial} · ${panelState.package}`
        : panelState.serial;
    } else {
      targetPill.textContent = 'No device';
    }
  };

  const applyPanelState = (next: AppPanelState) => {
    panelState = next;
    updateHeaderSummary();
    devicesView.setState(next);
    screenView.setTarget(next.serial, next.package, next.recordingActive, next.displaySize ?? null);
    logcatView.setTarget(next.serial, next.package);
    reconcileStreams();
  };

  const refreshState = async (): Promise<void> => {
    try {
      const res = await callServerTool(
        'app_get_state',
        panelState.workspace ? { workspace: panelState.workspace } : {},
      );
      if (res.ok === false) {
        setFooter(String(res.message ?? res.error ?? 'Failed to load ADB state.'), true);
        return;
      }
      applyPanelState({
        devices: Array.isArray(res.devices) ? (res.devices as AppPanelState['devices']) : [],
        serial: typeof res.serial === 'string' ? res.serial : null,
        package: typeof res.package === 'string' ? res.package : null,
        workspace: typeof res.workspace === 'string' ? res.workspace : null,
        workspaceMode: res.workspaceMode === 'workspace' ? 'workspace' : 'global',
        variants: Array.isArray(res.variants) ? (res.variants as AppPanelState['variants']) : [],
        installedPackages: Array.isArray(res.installedPackages)
          ? (res.installedPackages as string[])
          : [],
        recordingActive: res.recordingActive === true,
        wsPort: typeof res.wsPort === 'number' ? res.wsPort : null,
        displaySize:
          res.displaySize &&
          typeof res.displaySize === 'object' &&
          typeof (res.displaySize as { width?: unknown }).width === 'number' &&
          typeof (res.displaySize as { height?: unknown }).height === 'number'
            ? {
                width: (res.displaySize as { width: number }).width,
                height: (res.displaySize as { height: number }).height,
              }
            : null,
      });
    } catch (err) {
      setFooter(err instanceof Error ? err.message : String(err), true);
    }
  };

  const stopScreenPolling = () => {
    if (screenPollTimer) {
      clearTimeout(screenPollTimer);
      screenPollTimer = null;
    }
  };

  const stopLogcatPolling = () => {
    if (logcatPollTimer) {
      clearTimeout(logcatPollTimer);
      logcatPollTimer = null;
    }
  };

  const scheduleScreenPoll = () => {
    if (
      disposed ||
      !pollingMode ||
      activeTab !== 'screen' ||
      !panelState.serial ||
      panelState.recordingActive ||
      screenPollTimer
    ) {
      return;
    }
    screenPollTimer = setTimeout(() => {
      screenPollTimer = null;
      void runScreenPollTick();
    }, 350);
  };

  const runScreenPollTick = async () => {
    if (
      disposed ||
      !pollingMode ||
      activeTab !== 'screen' ||
      !panelState.serial ||
      panelState.recordingActive
    ) {
      return;
    }
    if (!screenPollBusy) {
      screenPollBusy = true;
      try {
        const res = await callServerTool('app_screen_frame', { serial: panelState.serial });
        if (
          res.ok !== false &&
          typeof res.dataBase64 === 'string' &&
          activeTab === 'screen' &&
          pollingMode
        ) {
          await screenView.handlePollingFrame(
            res.dataBase64,
            typeof res.width === 'number' ? res.width : undefined,
            typeof res.height === 'number' ? res.height : undefined,
          );
        }
      } catch {
        // Retry next tick.
      } finally {
        screenPollBusy = false;
      }
    }
    scheduleScreenPoll();
  };

  const scheduleLogcatPoll = () => {
    if (disposed || !pollingMode || activeTab !== 'logs' || !panelState.serial || logcatPollTimer) {
      return;
    }
    logcatPollTimer = setTimeout(() => {
      logcatPollTimer = null;
      void runLogcatPollTick();
    }, 1500);
  };

  const runLogcatPollTick = async () => {
    if (disposed || !pollingMode || activeTab !== 'logs' || !panelState.serial) return;
    if (!logcatPollBusy) {
      logcatPollBusy = true;
      try {
        const res = await callServerTool('app_logcat_poll', {
          serial: panelState.serial,
          ...(panelState.package ? { package: panelState.package } : {}),
          lines: 200,
          level: logcatView.getLevel(),
        });
        if (res.ok !== false && Array.isArray(res.lines) && activeTab === 'logs' && pollingMode) {
          logcatView.replaceFromPoll(res.lines.filter((l): l is string => typeof l === 'string'));
        }
      } catch {
        // Retry next tick.
      } finally {
        logcatPollBusy = false;
      }
    }
    scheduleLogcatPoll();
  };

  const reconcileStreams = () => {
    const wsOpen = ws?.readyState === WebSocket.OPEN;

    // 1. Screen stream: active ONLY when Screen tab is active and a serial is selected.
    const wantScreen = !disposed && activeTab === 'screen' && Boolean(panelState.serial);
    if (!wantScreen) {
      if (subscribedScreenKey !== null) {
        sendWsJson({ type: 'unsubscribe_screen' });
        subscribedScreenKey = null;
      }
      stopScreenPolling();
      screenView.deactivate();
      if (!wsOpen && !pollingMode) {
        screenView.setTransportMode('disconnected');
      }
    } else if (wsOpen && panelState.serial) {
      stopScreenPolling();
      const desiredScreenKey = `${panelState.serial}\0${forcePng ? 'png' : 'h264'}`;
      if (subscribedScreenKey !== desiredScreenKey) {
        subscribedScreenKey = desiredScreenKey;
        sendWsJson({
          type: 'subscribe_screen',
          serial: panelState.serial,
          maxSize: 720,
          maxFps: 30,
          forcePng,
        });
      }
    } else if (pollingMode && panelState.serial) {
      subscribedScreenKey = null;
      screenView.setTransportMode('polling');
      if (!panelState.recordingActive) {
        scheduleScreenPoll();
      } else {
        stopScreenPolling();
      }
    } else {
      screenView.setTransportMode('disconnected');
    }

    // 2. Logcat stream: active ONLY when Logs tab is active and a serial is selected.
    const wantLogs = !disposed && activeTab === 'logs' && Boolean(panelState.serial);
    if (!wantLogs) {
      if (subscribedLogcatKey !== null) {
        sendWsJson({ type: 'unsubscribe_logcat' });
        subscribedLogcatKey = null;
      }
      stopLogcatPolling();
    } else if (wsOpen && panelState.serial) {
      stopLogcatPolling();
      const desiredLogKey = `${panelState.serial}\0${panelState.package ?? ''}\0${logcatView.getLevel()}`;
      if (subscribedLogcatKey !== desiredLogKey) {
        subscribedLogcatKey = desiredLogKey;
        sendWsJson({
          type: 'subscribe_logcat',
          serial: panelState.serial,
          ...(panelState.package ? { package: panelState.package } : {}),
          level: logcatView.getLevel(),
        });
      }
    } else if (pollingMode && panelState.serial) {
      subscribedLogcatKey = null;
      scheduleLogcatPoll();
    }
  };

  const switchTab = (nextTab: PanelTab) => {
    activeTab = nextTab;
    for (const [id, btn] of tabButtons) {
      const isActive = id === nextTab;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    }
    devicesPane.hidden = nextTab !== 'devices';
    screenPane.hidden = nextTab !== 'screen';
    logsPane.hidden = nextTab !== 'logs';
    screenView.setActive(nextTab === 'screen');
    reconcileStreams();
  };

  for (const [id, btn] of tabButtons) {
    btn.addEventListener('click', () => switchTab(id));
  }

  const handleOpenPanelPayload = (raw: Record<string, unknown> | undefined) => {
    if (!raw) return;
    let targetChanged = false;
    let workspaceChanged = false;
    const nextState = { ...panelState };
    if (typeof raw.serial === 'string' && raw.serial.trim() && raw.serial !== panelState.serial) {
      nextState.serial = raw.serial.trim();
      targetChanged = true;
    }
    if (typeof raw.package === 'string' && raw.package.trim() && raw.package !== panelState.package) {
      nextState.package = raw.package.trim();
      targetChanged = true;
    }
    if (typeof raw.workspace === 'string' && raw.workspace.trim()) {
      const trimmedWorkspace = raw.workspace.trim();
      if (trimmedWorkspace !== panelState.workspace) {
        nextState.workspace = trimmedWorkspace;
        targetChanged = true;
        workspaceChanged = true;
      }
    }
    if (targetChanged) {
      applyPanelState(nextState);
    }
    if (workspaceChanged) {
      void refreshState();
    }
    if (isPanelTab(raw.tab)) {
      switchTab(raw.tab);
    }
  };

  const handleWsMessage = (event: MessageEvent) => {
    if (disposed) return;
    if (typeof event.data !== 'string') {
      if (activeTab !== 'screen') return;
      if (event.data instanceof ArrayBuffer) {
        screenView.handleBinaryFrame(event.data);
      } else if (event.data instanceof Blob) {
        void event.data.arrayBuffer().then((buf) => {
          if (!disposed && activeTab === 'screen') {
            screenView.handleBinaryFrame(buf);
          }
        });
      }
      return;
    }

    let msg: ServerWsMessage;
    try {
      msg = JSON.parse(event.data) as ServerWsMessage;
    } catch {
      return;
    }

    if (msg.type === 'screen_meta') {
      if (panelState.recordingActive && (!panelState.serial || msg.serial === panelState.serial)) {
        panelState = { ...panelState, recordingActive: false };
      }
      if (activeTab === 'screen') {
        screenView.handleScreenMeta(msg);
      }
      return;
    }
    if (msg.type === 'screen_paused') {
      if (!panelState.serial || msg.serial === panelState.serial) {
        panelState = { ...panelState, recordingActive: true };
        screenView.setRecordingPaused(true);
      }
      return;
    }
    if (msg.type === 'screen_error') {
      if (msg.message.includes('Unsupported input action')) {
        setFooter('Restart Antigravity / reload android-adb MCP server to activate keyboard input.', true);
      } else {
        setFooter(msg.message, true);
      }
      return;
    }
    if (msg.type === 'logcat_batch') {
      if (!panelState.serial || msg.serial === panelState.serial) {
        logcatView.appendLines(msg.lines);
      }
      return;
    }
    if (msg.type === 'device_state') {
      void refreshState();
    }
  };

  const scheduleWsReconnectOrFallback = (countFailure: boolean) => {
    if (disposed) return;
    if (countFailure) {
      wsAttemptFailures += 1;
    }

    if (wsAttemptFailures >= 2) {
      pollingMode = true;
      setWsStatusBadge('Polling', 'warn');
      setFooter('WebSocket unavailable — fell back to MCP polling.');
      reconcileStreams();
      return;
    }

    setWsStatusBadge('Reconnecting', 'warn');
    const delay = reconnectDelayMs;
    reconnectDelayMs = Math.min(8000, reconnectDelayMs * 2);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectWebSocket();
    }, delay);
  };

  const connectWebSocket = () => {
    if (disposed) return;
    const cfg = window.__ADB_WS_CONFIG__;
    if (!cfg?.wsUrl) {
      pollingMode = true;
      setWsStatusBadge('Polling', 'warn');
      setFooter('WebSocket config missing — using MCP polling fallback.');
      reconcileStreams();
      return;
    }

    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    setWsStatusBadge('Connecting', 'muted');
    let opened = false;
    let socket: WebSocket;
    try {
      socket = new WebSocket(cfg.wsUrl);
    } catch {
      scheduleWsReconnectOrFallback(true);
      return;
    }

    socket.binaryType = 'arraybuffer';
    ws = socket;

    socket.addEventListener('open', () => {
      if (disposed || ws !== socket) return;
      opened = true;
      wsAttemptFailures = 0;
      reconnectDelayMs = 500;
      pollingMode = false;
      subscribedScreenKey = null;
      subscribedLogcatKey = null;
      setWsStatusBadge('WS Live', 'ok');
      reconcileStreams();
    });

    socket.addEventListener('message', handleWsMessage);

    socket.addEventListener('close', () => {
      if (ws === socket) {
        ws = null;
      }
      subscribedScreenKey = null;
      subscribedLogcatKey = null;
      scheduleWsReconnectOrFallback(!opened);
    });
  };

  const teardown = () => {
    if (disposed) return;
    disposed = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    stopScreenPolling();
    stopLogcatPolling();
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          if (subscribedScreenKey !== null) ws.send(JSON.stringify({ type: 'unsubscribe_screen' }));
          if (subscribedLogcatKey !== null) ws.send(JSON.stringify({ type: 'unsubscribe_logcat' }));
        }
        ws.close();
      } catch {
        // Ignore close errors.
      }
      ws = null;
    }
    screenView.dispose();
  };

  // Register MCP App handlers BEFORE connect() so initial notifications are never missed.
  app.onhostcontextchanged = (ctx) => {
    applyHostContext(ctx);
  };
  app.ontoolinput = (params) => {
    handleOpenPanelPayload(params.arguments);
  };
  app.ontoolresult = (params) => {
    handleOpenPanelPayload(parseToolResultJson(params));
  };
  app.onteardown = async () => {
    teardown();
    return {};
  };

  window.addEventListener('pagehide', teardown);
  window.addEventListener('beforeunload', teardown);

  switchTab('devices');

  void (async () => {
    try {
      await app.connect();
      applyHostContext(app.getHostContext());
      const caps = app.getHostCapabilities();
      screenView.setCapabilities({
        canUpdateModelContext: Boolean(caps?.updateModelContext),
        canSendMessage: Boolean(caps?.message),
      });
      logcatView.setCapabilities(Boolean(caps?.message));
    } catch (err) {
      setFooter(
        `Host bridge unavailable: ${err instanceof Error ? err.message : String(err)}`,
        true,
      );
    }

    connectWebSocket();
    await refreshState();
  })();
}

bootstrap();
