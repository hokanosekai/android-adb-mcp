// Private app storage through `run-as`: pull files (SQLite with its -wal/-shm) to the host,
// list a directory, and read the process's memory and thread picture. Reads only; the
// device is never written.

import { redact } from './redact.ts';
import { requirePackage, type DiagnosticRun } from './diagnostics.ts';
import type { ProcessRun } from './adb.ts';
import { confirmAction, type Ask, type ApprovalState } from './approval.ts';

const targetProps = {
  serial: { type: 'string', description: 'Target ADB serial.' },
  package: { type: 'string', description: 'Installed applicationId (debuggable).' },
} as const;

export const APP_PATH_PATTERN = /^(?:files|cache|databases|shared_prefs|no_backup|code_cache)(?:\/[A-Za-z0-9_.\- ]+)*$/;
export const MAX_PULL_BYTES = 64 * 1024 * 1024;

export const appFileToolSchemas = [
  {
    name: 'adb_pull_app_file',
    description: 'Copy a private app file (via run-as) into a local temporary directory, including binary files. For an SQLite database, also pulls -wal and -shm sidecars (sqliteSidecars). Returns local file paths for inspection with sqlite3 or Read on the host. Asks for confirmation (session approval supported).',
    inputSchema: { type: 'object', properties: { ...targetProps, path: { type: 'string', description: 'Relative path under files/, cache/, databases/, shared_prefs/, no_backup/, or code_cache/.' }, sqliteSidecars: { type: 'boolean', description: 'Also pull <path>-wal and <path>-shm if they exist (true by default).' }, maxBytes: { type: 'number', description: `Maximum size per file (${MAX_PULL_BYTES} by default).` } }, required: ['path'], additionalProperties: false },
  },
  {
    name: 'adb_list_app_files',
    description: 'List a private app directory via run-as (ls -la) with bounded output. Read-only.',
    inputSchema: { type: 'object', properties: { ...targetProps, dir: { type: 'string', description: 'Relative directory (files, databases, files/models, etc.). Defaults to files.' } }, additionalProperties: false },
  },
  {
    name: 'adb_app_process',
    description: 'Read app process status: PID, RSS, and threads from /proc, total PSS from dumpsys meminfo, and free /data space. Read-only.',
    inputSchema: { type: 'object', properties: { ...targetProps }, additionalProperties: false },
  },
] as const;

export type AppFileDeps = {
  run: DiagnosticRun;
  processRun: ProcessRun;
  ask: Ask;
  approval?: ApprovalState;
  adbPath?: string;
  outputMaxChars?: number;
};
type Args = Record<string, unknown>;
type Result = { tool: string; ok: boolean; message: string; serial: string; package: string; [key: string]: unknown };

function shellQuote(value: string): string { return `'${value.replaceAll("'", "'\\''")}'`; }

export function validAppPath(path: unknown): path is string {
  return typeof path === 'string' && path.length <= 240 && !path.includes('..') && APP_PATH_PATTERN.test(path);
}

async function remoteSize(path: string, serial: string, packageName: string, run: DiagnosticRun): Promise<number | null> {
  const result = await run(['shell', 'run-as', packageName, 'stat', '-c', '%s', shellQuote(path)], serial);
  if (!result.ok) return null;
  const size = Number(result.stdout.trim().split(/\s+/)[0]);
  return Number.isFinite(size) ? size : null;
}

export async function runAppFileTool(name: string, args: Args, serial: string, selectedPackage: string, deps: AppFileDeps): Promise<Result> {
  const packageName = requirePackage({ package: typeof args.package === 'string' ? args.package : undefined }, selectedPackage);
  const failure = (message: string, extra: Record<string, unknown> = {}): Result => ({ tool: name, ok: false, serial, package: packageName, message, ...extra });
  const limit = Math.max(1, deps.outputMaxChars ?? 8000);

  if (name === 'adb_pull_app_file') {
    const path = args.path;
    if (!validAppPath(path)) return failure('Path must stay under files/, cache/, databases/, shared_prefs/, no_backup/, or code_cache/ without traversal.');
    const maxBytes = Math.min(MAX_PULL_BYTES, Math.max(1, Number(args.maxBytes) || MAX_PULL_BYTES));
    const sidecars = args.sqliteSidecars !== false && /\.(?:db|sqlite|sqlite3)$/.test(path);
    const wanted = [path, ...(sidecars ? [`${path}-wal`, `${path}-shm`] : [])];
    const sizes = await Promise.all(wanted.map((remote) => remoteSize(remote, serial, packageName, deps.run)));
    if (sizes[0] === null) return failure(`File not found or unreadable via run-as: ${path}. The app must be debuggable.`);
    const files = wanted.map((remote, index) => ({ remote, size: sizes[index] })).filter((file): file is { remote: string; size: number } => file.size !== null);
    const tooBig = files.find((file) => file.size > maxBytes);
    if (tooBig) return failure(`${tooBig.remote} is ${tooBig.size} bytes, exceeding the ${maxBytes}-byte limit.`);
    const command = `adb -s ${serial} exec-out run-as ${packageName} cat ${files.map((file) => file.remote).join(', ')}`;
    const confirmed = await confirmAction(deps.ask, deps.approval, { command, serial, packageName, details: files.map((file) => `${file.remote} (${file.size} bytes)`), question: 'Confirm copying these private files to this computer?' });
    if (!confirmed) return failure('Copy cancelled or confirmation unavailable.');
    // One portable sh: mktemp -d, then one exec-out per file redirected into the directory.
    const script = 'umask 077; base=${TMPDIR:-/tmp}; case "$base" in /*) ;; *) base=/tmp ;; esac; dir=$(mktemp -d "$base/android-adb-pull-XXXXXX") || exit 1; adb="$1"; serial="$2"; pkg="$3"; shift 3; for remote in "$@"; do local="$dir/$(basename "$remote")"; "$adb" -s "$serial" exec-out run-as "$pkg" cat "$remote" > "$local" || { rm -rf -- "$dir"; exit 1; }; printf "%s\\t%s\\n" "$local" "$(wc -c < "$local")"; done';
    const argv = ['sh', '-c', script, 'android-adb-pull', deps.adbPath ?? 'adb', serial, packageName, ...files.map((file) => file.remote)];
    const output = await deps.processRun(argv, { timeoutMs: 120_000 });
    if ((output.exitCode ?? output.code) !== 0) return failure(`Pull failed: ${redact(output.stderr ?? '').slice(0, 500) || 'unknown error'}`);
    const pulled = (output.stdout ?? '').trim().split(/\r?\n/).filter(Boolean).map((line) => {
      const [local, bytes] = line.split('\t');
      return { local, bytes: Number(bytes) };
    });
    if (pulled.length !== files.length || pulled.some((file) => !file.local?.startsWith('/'))) return failure('Incomplete copy: unexpected output from transfer script.');
    const result = files.map((file, index) => ({ remote: file.remote, local: pulled[index].local, bytes: pulled[index].bytes, complete: pulled[index].bytes === file.size }));
    return { tool: name, ok: true, serial, package: packageName, message: `${result.length} file(s) copied to ${result[0].local.replace(/\/[^/]+$/, '')}.`, files: result, directory: result[0].local.replace(/\/[^/]+$/, '') };
  }

  if (name === 'adb_list_app_files') {
    const dir = typeof args.dir === 'string' && args.dir.length ? args.dir.replace(/\/+$/, '') : 'files';
    if (!validAppPath(dir)) return failure('Directory must stay under files/, cache/, databases/, shared_prefs/, no_backup/, or code_cache/.');
    const result = await deps.run(['shell', 'run-as', packageName, 'ls', '-la', shellQuote(dir)], serial);
    if (!result.ok) return failure(`run-as ls failed: ${redact(result.stderr || result.error || 'ADB error').slice(0, 500)}`);
    const listing = redact(result.stdout);
    return { tool: name, ok: true, serial, package: packageName, message: `Contents of ${dir}.`, dir, listing: listing.slice(0, limit), complete: listing.length <= limit && !result.isStdoutTruncated };
  }

  if (name === 'adb_app_process') {
    const pidResult = await deps.run(['shell', 'pidof', packageName], serial);
    const pid = pidResult.stdout.trim().split(/\s+/)[0] || null;
    const [status, meminfo, df] = await Promise.all([
      pid ? deps.run(['shell', 'run-as', packageName, 'cat', `/proc/${pid}/status`], serial) : Promise.resolve(null),
      deps.run(['shell', 'dumpsys', 'meminfo', packageName], serial),
      deps.run(['shell', 'df', '-k', '/data'], serial),
    ]);
    const field = (source: string, key: string) => source.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'))?.[1]?.trim() ?? null;
    const kb = (value: string | null) => { const match = value?.match(/(\d+)\s*kB/i); return match ? Number(match[1]) : null; };
    const statusText = status?.ok ? status.stdout : '';
    const pssMatch = meminfo.ok ? meminfo.stdout.match(/TOTAL PSS:\s*(\d+)/) ?? meminfo.stdout.match(/^\s*TOTAL\s+(\d+)/m) : null;
    const dfLine = df.ok ? df.stdout.trim().split(/\r?\n/).at(-1) ?? '' : '';
    const dfFields = dfLine.split(/\s+/);
    const freeKb = dfFields.length >= 4 ? Number(dfFields[3]) : null;
    return {
      tool: name, ok: true, serial, package: packageName,
      message: pid ? `Process ${pid} active.` : 'Application stopped.',
      pid,
      rssKb: kb(field(statusText, 'VmRSS')),
      vmSizeKb: kb(field(statusText, 'VmSize')),
      threads: field(statusText, 'Threads') ? Number(field(statusText, 'Threads')) : null,
      state: field(statusText, 'State'),
      totalPssKb: pssMatch ? Number(pssMatch[1]) : null,
      dataFreeKb: Number.isFinite(freeKb as number) ? freeKb : null,
    };
  }

  return failure(`Unknown tool: ${name}`);
}
