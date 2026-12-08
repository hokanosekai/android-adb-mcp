import { homedir } from 'node:os';
import { join } from 'node:path';

export type AdbMcpConfig = {
  adbPath: string;
  defaultSerial: string;
  logcatLines: number;
  outputMaxChars: number;
  appIdOverride: string;
  scrcpyServerPath: string;
  workspace: string;
  dataDir: string;
  skipInternalConfirm: boolean;
  appHtmlPath: string;
};

function parseCliFlag(argv: readonly string[], flag: string): string | undefined {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === flag) {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) return next;
      return '';
    }
    if (arg.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1);
    }
  }
  return undefined;
}

function parsePositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.max(1, Math.min(max, parsed));
}

function parseBoolFlag(raw: string | undefined): boolean {
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === '1' || normalized === 'true';
}

function defaultDataDir(env: Record<string, string | undefined>): string {
  const xdgDataHome = env.XDG_DATA_HOME?.trim();
  if (xdgDataHome) return join(xdgDataHome, 'android-adb-mcp');
  const home = env.HOME?.trim() || homedir();
  return join(home, '.local', 'share', 'android-adb-mcp');
}

/**
 * Loads server and CLI configuration from command-line arguments and environment variables.
 */
export function loadConfig(
  argv: readonly string[] = process.argv.slice(2),
  env: Record<string, string | undefined> = process.env,
): AdbMcpConfig {
  const cliDataDir = parseCliFlag(argv, '--data-dir');
  const cliWorkspace = parseCliFlag(argv, '--workspace');

  return {
    adbPath: env.ADB_PATH?.trim() || 'adb',
    defaultSerial: env.ADB_DEFAULT_SERIAL?.trim() || '',
    logcatLines: parsePositiveInt(env.ADB_LOGCAT_LINES, 200, 5000),
    outputMaxChars: parsePositiveInt(env.ADB_OUTPUT_MAX_CHARS, 8000, 1_000_000),
    appIdOverride: env.ADB_APP_ID_OVERRIDE?.trim() || '',
    scrcpyServerPath: env.SCRCPY_SERVER_PATH?.trim() || '',
    workspace: (cliWorkspace !== undefined ? cliWorkspace : env.ADB_WORKSPACE)?.trim() || '',
    dataDir: (cliDataDir !== undefined ? cliDataDir : env.ADB_DATA_DIR)?.trim() || defaultDataDir(env),
    skipInternalConfirm: parseBoolFlag(env.ADB_SKIP_INTERNAL_CONFIRM),
    appHtmlPath: env.ADB_APP_HTML?.trim() || '',
  };
}
