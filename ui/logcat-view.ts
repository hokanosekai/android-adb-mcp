import {
  appendLogLines,
  compileLogQueryMatcher,
  filterLogLines,
  parseLogLinePriority,
} from './helpers.ts';
import type { CallServerToolFn, LogLevel } from './types.ts';

const MAX_LOG_LINES = 1500;
const SEND_MAX_LINES = 120;
const SEND_MAX_CHARS = 6000;

export type LogcatViewCallbacks = {
  callServerTool: CallServerToolFn;
  onSendLogsToAgent?: (text: string) => Promise<void>;
  onFilterChanged?: (level: LogLevel) => void;
  onStatus: (message: string, isError?: boolean) => void;
};

/**
 * Manages the Live Logcat tab: bounded 1,500-line ring buffer, level and tag/regex
 * filtering, Pause/Resume, Auto-scroll, Clear Logcat, and `sendMessage` export.
 */
export class LogcatView {
  private readonly root: HTMLElement;
  private readonly callbacks: LogcatViewCallbacks;

  private serial: string | null = null;
  private packageName: string | null = null;
  private level: LogLevel = 'V';
  private query = '';
  private paused = false;
  private autoScroll = true;
  private canSendMessage: boolean;
  private buffer: string[] = [];
  private renderScheduled = false;

  private levelSelectEl!: HTMLSelectElement;
  private filterInputEl!: HTMLInputElement;
  private pauseBtnEl!: HTMLButtonElement;
  private autoScrollBtnEl!: HTMLButtonElement;
  private clearBtnEl!: HTMLButtonElement;
  private sendBtnEl: HTMLButtonElement | null = null;
  private countBadgeEl!: HTMLElement;
  private logViewportEl!: HTMLElement;
  private statusEl!: HTMLElement;

  constructor(
    root: HTMLElement,
    options: { canSendMessage: boolean },
    callbacks: LogcatViewCallbacks,
  ) {
    this.root = root;
    this.canSendMessage = options.canSendMessage;
    this.callbacks = callbacks;
    this.buildDom();
  }

  /**
   * Updates active serial/package context, clearing stale lines when target changes.
   */
  setTarget(serial: string | null, packageName: string | null): void {
    const changed = this.serial !== serial || this.packageName !== packageName;
    this.serial = serial;
    this.packageName = packageName;
    if (changed) {
      this.buffer = [];
      this.scheduleRender();
    }
    this.updateButtonStates();
  }

  /**
   * Updates capability visibility for the "Send Logs to Agent" button.
   */
  setCapabilities(canSendMessage: boolean): void {
    this.canSendMessage = canSendMessage;
    if (this.sendBtnEl) {
      this.sendBtnEl.hidden = !canSendMessage;
    }
  }

  /**
   * Returns the current minimum log priority level.
   */
  getLevel(): LogLevel {
    return this.level;
  }

  /**
   * Appends incoming lines into the bounded ring buffer (ignored while paused).
   */
  appendLines(incoming: readonly string[]): void {
    if (this.paused || incoming.length === 0) return;
    this.buffer = appendLogLines(this.buffer, incoming, MAX_LOG_LINES);
    this.scheduleRender();
  }

  /**
   * Replaces buffer lines from a polling snapshot, preserving ring cap.
   */
  replaceFromPoll(lines: readonly string[]): void {
    if (this.paused) return;
    this.buffer = appendLogLines([], lines, MAX_LOG_LINES);
    this.scheduleRender();
  }

  private buildDom(): void {
    this.root.textContent = '';
    const layout = document.createElement('div');
    layout.className = 'logcat-layout';

    const controls = document.createElement('div');
    controls.className = 'logcat-toolbar';

    this.levelSelectEl = document.createElement('select');
    this.levelSelectEl.className = 'input-control input-compact';
    this.levelSelectEl.ariaLabel = 'Minimum log priority';
    for (const lvl of ['V', 'D', 'I', 'W', 'E', 'F'] as const) {
      const opt = document.createElement('option');
      opt.value = lvl;
      opt.textContent = `${lvl}+`;
      this.levelSelectEl.appendChild(opt);
    }
    this.levelSelectEl.addEventListener('change', () => {
      this.level = this.levelSelectEl.value as LogLevel;
      this.scheduleRender();
      this.callbacks.onFilterChanged?.(this.level);
    });

    this.filterInputEl = document.createElement('input');
    this.filterInputEl.type = 'text';
    this.filterInputEl.className = 'input-control input-compact mono';
    this.filterInputEl.placeholder = 'Filter tag or /regex/…';
    this.filterInputEl.ariaLabel = 'Filter logcat lines';
    this.filterInputEl.addEventListener('input', () => {
      this.query = this.filterInputEl.value;
      const { isInvalidRegex } = compileLogQueryMatcher(this.query);
      this.filterInputEl.classList.toggle('is-warn', isInvalidRegex);
      this.filterInputEl.title = isInvalidRegex
        ? 'Invalid regex — matching as plain text substring'
        : '';
      this.scheduleRender();
    });

    const btnRow = document.createElement('div');
    btnRow.className = 'toolbar-group';

    this.pauseBtnEl = this.makeBtn('Pause', () => {
      this.paused = !this.paused;
      this.pauseBtnEl.textContent = this.paused ? 'Resume' : 'Pause';
      this.pauseBtnEl.classList.toggle('is-active', this.paused);
    });

    this.autoScrollBtnEl = this.makeBtn('Auto-scroll', () => {
      this.autoScroll = !this.autoScroll;
      this.autoScrollBtnEl.classList.toggle('is-active', this.autoScroll);
      if (this.autoScroll) {
        this.logViewportEl.scrollTop = this.logViewportEl.scrollHeight;
      }
    });
    this.autoScrollBtnEl.classList.add('is-active');

    this.clearBtnEl = this.makeBtn('Clear', () => {
      void this.clearLogs();
    });

    this.countBadgeEl = document.createElement('span');
    this.countBadgeEl.className = 'badge badge-muted mono';
    this.countBadgeEl.textContent = '0 lines';

    btnRow.append(this.pauseBtnEl, this.autoScrollBtnEl, this.clearBtnEl, this.countBadgeEl);

    if (this.canSendMessage) {
      this.sendBtnEl = document.createElement('button');
      this.sendBtnEl.type = 'button';
      this.sendBtnEl.className = 'btn btn-primary btn-xs';
      this.sendBtnEl.textContent = 'Send Logs to Agent';
      this.sendBtnEl.addEventListener('click', () => {
        void this.sendLogsToAgent();
      });
      btnRow.appendChild(this.sendBtnEl);
    }

    controls.append(this.levelSelectEl, this.filterInputEl, btnRow);

    this.logViewportEl = document.createElement('div');
    this.logViewportEl.className = 'logcat-viewport mono';
    this.logViewportEl.setAttribute('role', 'log');
    this.logViewportEl.setAttribute('aria-live', 'polite');

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'inline-status';
    this.statusEl.hidden = true;

    layout.append(controls, this.logViewportEl, this.statusEl);
    this.root.appendChild(layout);
    this.renderLines();
  }

  private makeBtn(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary btn-xs';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private updateButtonStates(): void {
    const noSerial = !this.serial;
    this.clearBtnEl.disabled = noSerial;
    if (this.sendBtnEl) {
      this.sendBtnEl.disabled = noSerial || !this.canSendMessage;
    }
  }

  private scheduleRender(): void {
    if (this.renderScheduled) return;
    this.renderScheduled = true;
    requestAnimationFrame(() => {
      this.renderScheduled = false;
      this.renderLines();
    });
  }

  private renderLines(): void {
    const filtered = filterLogLines(this.buffer, { level: this.level, query: this.query });
    this.countBadgeEl.textContent =
      filtered.length === this.buffer.length
        ? `${filtered.length} lines`
        : `${filtered.length}/${this.buffer.length}`;

    this.logViewportEl.textContent = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'logcat-empty';
      empty.textContent = this.serial
        ? this.buffer.length === 0
          ? `Waiting for logcat output from ${this.serial}${this.packageName ? ` (${this.packageName})` : ''}…`
          : 'No log lines match the current filter.'
        : 'Select a device in the Devices tab to stream live logcat.';
      this.logViewportEl.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const line of filtered) {
      const row = document.createElement('div');
      const prio = parseLogLinePriority(line);
      row.className = `log-line${prio ? ` log-${prio}` : ''}`;
      row.textContent = line;
      fragment.appendChild(row);
    }
    this.logViewportEl.appendChild(fragment);

    if (this.autoScroll) {
      this.logViewportEl.scrollTop = this.logViewportEl.scrollHeight;
    }
  }

  private async clearLogs(): Promise<void> {
    this.buffer = [];
    this.renderLines();
    if (!this.serial) return;
    try {
      const res = await this.callbacks.callServerTool('app_device_action', {
        action: 'clear_logcat',
        serial: this.serial,
      });
      if (res.ok === false) {
        this.showStatus(String(res.message ?? res.error ?? 'Failed to clear logcat.'), true);
        return;
      }
      this.showStatus('Device logcat buffer cleared.', false);
    } catch (err) {
      this.showStatus(err instanceof Error ? err.message : String(err), true);
    }
  }

  private async sendLogsToAgent(): Promise<void> {
    if (!this.callbacks.onSendLogsToAgent) return;
    const filtered = filterLogLines(this.buffer, { level: this.level, query: this.query });
    const tail = filtered.slice(-SEND_MAX_LINES);
    if (tail.length === 0) {
      this.showStatus('No matching log lines to send.', true);
      return;
    }

    let snippet = tail.join('\n');
    if (snippet.length > SEND_MAX_CHARS) {
      snippet = snippet.slice(snippet.length - SEND_MAX_CHARS);
    }

    const header = [
      `Android Logcat Snippet`,
      `Device: ${this.serial ?? '(none)'}`,
      `Package: ${this.packageName ?? '(all)'}`,
      `Filter: level=${this.level}+${this.query.trim() ? `, query=${JSON.stringify(this.query.trim())}` : ''}`,
      '',
    ].join('\n');

    try {
      await this.callbacks.onSendLogsToAgent(`${header}\`\`\`\n${snippet}\n\`\`\``);
      this.showStatus(`Sent ${tail.length} log line(s) to chat.`, false);
    } catch (err) {
      this.showStatus(err instanceof Error ? err.message : String(err), true);
    }
  }

  private showStatus(message: string, isError: boolean): void {
    this.statusEl.hidden = false;
    this.statusEl.className = `inline-status ${isError ? 'is-error' : 'is-ok'}`;
    this.statusEl.textContent = message;
    this.callbacks.onStatus(message, isError);
  }
}
