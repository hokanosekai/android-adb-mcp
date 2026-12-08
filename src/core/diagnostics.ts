import { listAdbDevices, runAdbDiagnostic, type AdbResult } from './adb.ts';
import { parseAdbDevices } from './targets.ts';

export type LogLevel = 'V' | 'D' | 'I' | 'W' | 'E' | 'F';
export type DiagnosticArgs = { serial?: string; package?: string; lines?: number; level?: LogLevel; tag?: string };
export type DiagnosticRun = (argv: string[], serial: string) => Promise<Pick<AdbResult, 'ok' | 'stdout' | 'stderr' | 'exitCode' | 'error'> & { timedOut?: boolean; isStdoutTruncated?: boolean }>;

type ToolSchema = {
  name: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, { type: 'string' | 'number' | 'boolean' | 'array'; description: string; enum?: string[]; items?: { type: 'string' } }>; required?: string[]; additionalProperties: false };
};

const targetProperties = {
  serial: { type: 'string' as const, description: 'Target ADB serial. Uses the active selection if omitted.' },
};
const appProperties = {
  ...targetProperties,
  package: { type: 'string' as const, description: 'Installed applicationId. Uses the active selection if omitted.' },
};

export const diagnosticToolSchemas: ToolSchema[] = [
  { name: 'adb_list_devices', description: 'List Android devices and their ADB connection state.', inputSchema: { type: 'object', properties: targetProperties, additionalProperties: false } },
  { name: 'adb_inspect_device', description: 'Read the model and Android version of the selected device.', inputSchema: { type: 'object', properties: targetProperties, additionalProperties: false } },
  { name: 'adb_inspect_app', description: 'Check whether an Android package is installed, its PID, and its launcher activity.', inputSchema: { type: 'object', properties: appProperties, additionalProperties: false } },
  { name: 'adb_logcat', description: 'Return a recent logcat snapshot filtered by PID, optional filterspecs (tags), and minimum priority level.', inputSchema: { type: 'object', properties: { ...appProperties, lines: { type: 'number', description: 'Maximum number of lines (capped by logcat_lines).' }, level: { type: 'string', description: 'Minimum priority level to include (V, D, I, W, E, or F).', enum: ['V', 'D', 'I', 'W', 'E', 'F'] }, tag: { type: 'string', description: 'Exact Android tag to filter (shorthand for tags: ["TAG:V"]).' }, tags: { type: 'array', description: 'Device-side logcat filterspecs, e.g. ["MyApp:V","AndroidRuntime:E","*:S"].', items: { type: 'string' } }, pidFilter: { type: 'boolean', description: 'Restrict to the app PID (true by default; set false to view native logs from other processes).' } }, additionalProperties: false } },
  { name: 'adb_clear_logcat', description: 'Clear the device logcat buffers after confirmation.', inputSchema: { type: 'object', properties: targetProperties, additionalProperties: false } },
  { name: 'adb_logcat_follow', description: 'Start, read, or stop a continuous logcat capture for the selected package. Lines are kept in a bounded buffer.', inputSchema: { type: 'object', properties: { ...appProperties, action: { type: 'string', description: 'Action on the continuous capture.', enum: ['start', 'read', 'stop'] }, tag: { type: 'string', description: 'Exact Android tag to filter (start).' }, tags: { type: 'array', description: 'Logcat filterspecs (start), e.g. ["MyApp:V","AndroidRuntime:E"].', items: { type: 'string' } }, lines: { type: 'number', description: 'Number of lines to read, maximum 500.' } }, required: ['action'], additionalProperties: false } },
  { name: 'adb_get_ui_tree', description: 'Return a compact projection of the visible UI tree for the foreground app: class, id, text, desc, bounds, and center=(x,y) for clickable nodes. filter (regex) keeps only matching lines.', inputSchema: { type: 'object', properties: { ...appProperties, filter: { type: 'string', description: 'Regular expression applied to each line of the projection.' } }, additionalProperties: false } },
];

function requireSerial(args: DiagnosticArgs, selectedSerial: string): string {
  const serial = args.serial?.trim() || selectedSerial.trim();
  if (!serial) throw new Error('No serial selected. Pass serial or choose a device in the Android ADB panel.');
  return serial;
}

export function requirePackage(args: DiagnosticArgs, selectedPackage: string): string {
  const packageName = args.package?.trim() || selectedPackage.trim();
  if (!packageName) throw new Error('No package selected. Pass package or select an application in the Android ADB panel.');
  if (!/^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)+$/.test(packageName)) {
    throw new Error('Package must be a valid Android applicationId.');
  }
  return packageName;
}

export async function clearLogcat(
  serial: string,
  ask: (question: string, options: string[]) => Promise<string>,
  run: DiagnosticRun,
): Promise<{ ok: boolean; serial: string; message: string }> {
  const command = `adb -s ${serial} logcat -c`;
  let answer = '';
  try { answer = await ask(`Command: ${command}\nTarget serial: ${serial}\nConfirm clearing the logcat buffers?`, ['Yes, clear', 'Cancel']); }
  catch { return { ok: false, serial, message: 'Action cancelled or confirmation unavailable.' }; }
  if (answer !== 'Yes, clear') return { ok: false, serial, message: 'Action cancelled.' };
  const result = await run(['logcat', '-c'], serial);
  if (!result.ok) throw new Error(result.error ?? `Failed to clear logcat on ${serial}: ${result.stderr}`);
  return { ok: true, serial, message: 'Logcat buffers cleared.' };
}

function failureText(result: { error?: string; stderr: string }, fallback: string): string {
  const error = result.error || fallback;
  return result.stderr && !error.includes(result.stderr) ? `${error}: ${result.stderr}` : error;
}

function check(result: Awaited<ReturnType<DiagnosticRun>>, serial: string): string {
  if (!result.ok) throw new Error(failureText(result, `ADB command failed for ${serial}`));
  return result.stdout.trim();
}

export async function inspectAndroidDevice(
  args: DiagnosticArgs,
  run: DiagnosticRun = (argv, serial) => runAdbDiagnostic(argv, serial),
  selectedSerial = '',
): Promise<{ serial: string; model: string; androidVersion: string; sdk: string }> {
  const serial = requireSerial(args, selectedSerial);
  const read = async (property: string) => check(await run(['shell', 'getprop', property], serial), serial);
  const [model, androidVersion, sdk] = await Promise.all([
    read('ro.product.model'), read('ro.build.version.release'), read('ro.build.version.sdk'),
  ]);
  return { serial, model, androidVersion, sdk };
}

export async function inspectAndroidApp(
  args: DiagnosticArgs,
  run: DiagnosticRun = (argv, serial) => runAdbDiagnostic(argv, serial),
  selectedSerial = '',
  selectedPackage = '',
): Promise<{ serial: string; package: string; installed: boolean; pid: string | null; launcherActivity: string | null }> {
  const serial = requireSerial(args, selectedSerial);
  const packageName = requirePackage(args, selectedPackage);
  const pathResult = await run(['shell', 'cmd', 'package', 'path', packageName], serial);
  if (!pathResult.ok) throw new Error(failureText(pathResult, `Failed to inspect ${packageName}`));
  const installed = pathResult.stdout.trim().startsWith('package:');
  if (!installed) return { serial, package: packageName, installed: false, pid: null, launcherActivity: null };
  const [pidResult, activityResult] = await Promise.all([
    run(['shell', 'pidof', packageName], serial),
    run(['shell', 'cmd', 'package', 'resolve-activity', '--brief', '-a', 'android.intent.action.MAIN', '-c', 'android.intent.category.LAUNCHER', packageName], serial),
  ]);
  const pidValue = pidResult.stdout.trim().split(/\s+/)[0] || null;
  const processStopped = pidResult.exitCode === 1 && !pidValue && !pidResult.timedOut;
  if (!pidResult.ok && !processStopped) throw new Error(failureText(pidResult, `Failed to resolve PID for ${packageName}`));
  if (!activityResult.ok) throw new Error(failureText(activityResult, `Failed to resolve launcher activity for ${packageName}`));
  const activityLines = activityResult.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const launcherActivity = /no activity found/i.test(activityResult.stdout)
    ? null
    : activityLines.at(-1) ?? null;
  return { serial, package: packageName, installed, pid: pidValue, launcherActivity };
}

export async function listAndroidDevices(options: Parameters<typeof listAdbDevices>[0] = {}) {
  const result = await listAdbDevices(options);
  if (!result.ok) throw new Error(failureText(result, 'Failed to list ADB devices.'));
  return parseAdbDevices(result.stdout);
}
