export type PanelTab = 'devices' | 'screen' | 'logs';
export type LogLevel = 'V' | 'D' | 'I' | 'W' | 'E' | 'F';
export type TransportMode = 'h264' | 'png' | 'polling' | 'disconnected';

export type AdbWsBootstrapConfig = {
  wsUrl: string;
  connectOrigin: string;
  token: string;
};

export type AndroidDevice = {
  serial: string;
  state: string;
  product?: string;
  model?: string;
  device?: string;
  transportId?: string;
};

export type GradleVariant = {
  name: string;
  applicationId: string;
};

export type AppPanelState = {
  devices: AndroidDevice[];
  serial: string | null;
  package: string | null;
  workspace: string | null;
  workspaceMode: 'workspace' | 'global';
  variants: GradleVariant[];
  installedPackages: string[];
  recordingActive: boolean;
  wsPort: number | null;
  displaySize?: { width: number; height: number } | null;
};

export type UiOverlayNode = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  text: string;
  contentDesc: string;
  resourceId: string;
  className: string;
  clickable: boolean;
  enabled: boolean;
  focused: boolean;
  hierarchyPath?: string;
};

export type UiComment = {
  id: number;
  text: string;
  x: number;
  y: number;
  node: UiOverlayNode | null;
};

export type ScreenMetaMessage = {
  type: 'screen_meta';
  serial: string;
  mode: 'h264' | 'png';
  width: number;
  height: number;
  codec?: string;
};

export type ScreenPausedMessage = {
  type: 'screen_paused';
  serial: string;
  reason?: string;
};

export type ScreenErrorMessage = {
  type: 'screen_error';
  serial: string;
  message: string;
};

export type LogcatBatchMessage = {
  type: 'logcat_batch';
  serial: string;
  lines: string[];
};

export type DeviceStateMessage = {
  type: 'device_state';
  serial: string;
  status: string;
};

export type ServerWsMessage =
  | ScreenMetaMessage
  | ScreenPausedMessage
  | ScreenErrorMessage
  | LogcatBatchMessage
  | DeviceStateMessage;

export type CallServerToolFn = (
  name: string,
  args?: Record<string, unknown>,
) => Promise<Record<string, unknown>>;
