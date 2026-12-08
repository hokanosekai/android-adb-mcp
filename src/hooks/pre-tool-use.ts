import { readFile } from 'node:fs/promises';
import { classifyBashCommand, classifyScriptInvocation } from '../core/bash-guard.ts';

export type PreToolUseDecision =
  | { decision: 'allow'; reason?: string }
  | { decision: 'deny' | 'ask' | 'force_ask'; reason: string };

const ALLOW: PreToolUseDecision = { decision: 'allow' };

export type PreToolUseDeps = {
  readFile?: (path: string) => Promise<string>;
  cwd?: () => string;
};

const MUTATING_ADB_TOOL_PATTERN =
  /adb_(tap|tap_element|swipe|key|input_text|install_apk|deploy|launch_app|stop_app|clear_logcat|read_app_file|pull_app_file|set_screen|set_connectivity|demo_mode|screenrecord|scrcpy_record)(?:_start|_stop)?$/i;

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === 'string' && value.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  return {};
}

function firstNonEmptyString(...values: unknown[]): string {
  for (const val of values) {
    if (typeof val === 'string' && val.trim().length > 0) {
      return val;
    }
  }
  return '';
}

function extractToolName(payload: Record<string, unknown>): string {
  const toolCall = asRecord(payload.toolCall);
  return firstNonEmptyString(
    toolCall.name,
    toolCall.toolName,
    payload.tool_name,
    payload.toolName,
    payload.name,
  ).trim();
}

function extractToolArgs(payload: Record<string, unknown>): Record<string, unknown> {
  const toolCall = asRecord(payload.toolCall);
  const candidate =
    toolCall.args ??
    toolCall.arguments ??
    payload.tool_input ??
    payload.toolInput ??
    payload.args ??
    payload.arguments;
  return asRecord(candidate);
}

function extractCwd(
  payload: Record<string, unknown>,
  args: Record<string, unknown>,
  deps?: PreToolUseDeps,
): string {
  const toolCall = asRecord(payload.toolCall);
  const found = firstNonEmptyString(
    args.Cwd,
    args.cwd,
    payload.cwd,
    payload.workspace,
    payload.workspaceRoot,
    toolCall.cwd,
  ).trim();
  if (found) return found;
  return deps?.cwd?.() ?? process.cwd();
}

function evaluateMcpTool(
  rawToolName: string,
  toolArgs: Record<string, unknown>,
  serverName = '',
): PreToolUseDecision {
  if (serverName && !/adb/i.test(serverName)) {
    return ALLOW;
  }

  const match = rawToolName.match(MUTATING_ADB_TOOL_PATTERN);
  if (!match) {
    return ALLOW;
  }

  const canonicalTool = match[0].toLowerCase();
  const serial = typeof toolArgs.serial === 'string' && toolArgs.serial.trim()
    ? ` on ${toolArgs.serial.trim()}`
    : '';
  const pkg = typeof toolArgs.package === 'string' && toolArgs.package.trim()
    ? ` (${toolArgs.package.trim()})`
    : '';

  if (canonicalTool === 'adb_clear_logcat') {
    return {
      decision: 'force_ask',
      reason: `Confirm clearing Android logcat buffers${serial} via ${canonicalTool}.`,
    };
  }

  if (toolArgs.allowSystemUi === true) {
    return {
      decision: 'force_ask',
      reason: `Confirm ${canonicalTool}${serial}${pkg} with allowSystemUi=true (targets a system window outside the app).`,
    };
  }

  return {
    decision: 'ask',
    reason: `Confirm mutating Android ADB action ${canonicalTool}${serial}${pkg}.`,
  };
}

/**
 * Evaluates an Antigravity `PreToolUse` hook JSON payload and returns `{ decision: 'allow' }`
 * or `{ decision: 'deny' | 'ask' | 'force_ask', reason }`.
 */
export async function evaluatePreToolUse(
  payload: unknown,
  deps: PreToolUseDeps = {},
): Promise<PreToolUseDecision> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return ALLOW;
  }
  const record = payload as Record<string, unknown>;
  const toolName = extractToolName(record);
  if (!toolName) {
    return ALLOW;
  }

  const args = extractToolArgs(record);
  const normalizedTool = toolName.toLowerCase();

  if (normalizedTool === 'run_command' || normalizedTool === 'bash') {
    const command = firstNonEmptyString(
      args.CommandLine,
      args.commandLine,
      args.command,
      args.cmd,
    );
    if (!command.trim()) {
      return ALLOW;
    }

    const bashDecision = classifyBashCommand(command);
    if (bashDecision.kind === 'deny') {
      return { decision: 'deny', reason: bashDecision.reason };
    }
    if (bashDecision.kind === 'confirm') {
      return { decision: 'ask', reason: bashDecision.reason };
    }

    const readFn = deps.readFile ?? ((filePath: string) => readFile(filePath, 'utf8'));
    const cwd = extractCwd(record, args, deps);
    const scriptDecision = await classifyScriptInvocation(
      {
        fs: { read: readFn },
        session: { cwd: () => cwd },
      },
      command,
    );
    if (scriptDecision.kind === 'deny') {
      return { decision: 'deny', reason: scriptDecision.reason };
    }
    if (scriptDecision.kind === 'confirm') {
      return { decision: 'ask', reason: scriptDecision.reason };
    }
    return ALLOW;
  }

  if (normalizedTool === 'call_mcp_tool' || normalizedTool === 'mcp_tool') {
    const serverName = firstNonEmptyString(
      args.ServerName,
      args.serverName,
      args.server_name,
    ).trim();
    const mcpToolName = firstNonEmptyString(
      args.ToolName,
      args.toolName,
      args.tool_name,
    ).trim();
    if (!mcpToolName) {
      return ALLOW;
    }
    const mcpArgs = asRecord(args.Arguments ?? args.arguments);
    return evaluateMcpTool(mcpToolName, mcpArgs, serverName);
  }

  return evaluateMcpTool(toolName, args);
}

async function readStdinText(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function main(): Promise<void> {
  let decision: PreToolUseDecision = ALLOW;
  try {
    const raw = await readStdinText();
    if (raw.trim().length > 0) {
      const parsed: unknown = JSON.parse(raw);
      decision = await evaluatePreToolUse(parsed);
    }
  } catch {
    decision = ALLOW;
  }
  process.stdout.write(`${JSON.stringify(decision)}\n`);
}

if (import.meta.main) {
  void main().catch(() => {
    process.stdout.write('{"decision":"allow"}\n');
  });
}
