import { ScreenDecoder } from './decoder.ts';
import { canvasPointToDevicePoint, computeContainedBox, type DevicePoint } from './helpers.ts';
import type {
  CallServerToolFn,
  ScreenMetaMessage,
  TransportMode,
  UiOverlayNode,
} from './types.ts';

export type ScreenViewCallbacks = {
  callServerTool: CallServerToolFn;
  sendWsInput: (payload: Record<string, unknown>) => boolean;
  onAttachToChat?: (text: string) => Promise<void>;
  onRecordingStateChanged?: (active: boolean) => void;
  onRequirePngFallback: (reason: string) => void;
  onStatus: (message: string, isError?: boolean) => void;
};

type DragState = {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startTime: number;
  startPoint: DevicePoint;
};

/**
 * Manages the Live Screen & UI Tree tab: responsive WebCodecs/PNG `<canvas>`,
 * click-to-tap and drag-to-swipe input, nav toolbar, clickable SVG UI-tree overlay,
 * recording banner, and `updateModelContext` chat attachment.
 */
export class ScreenView {
  private readonly root: HTMLElement;
  private readonly callbacks: ScreenViewCallbacks;
  private readonly canUpdateModelContext: boolean;

  private serial: string | null = null;
  private packageName: string | null = null;
  private deviceWidth = 0;
  private deviceHeight = 0;
  private transportMode: TransportMode = 'disconnected';
  private recordingPaused = false;
  private overlayEnabled = false;
  private overlayNodes: UiOverlayNode[] = [];
  private canAttachToChat = false;

  private stageEl!: HTMLElement;
  private canvasEl!: HTMLCanvasElement;
  private overlaySvgEl!: SVGSVGElement;
  private rippleLayerEl!: HTMLElement;
  private tooltipEl!: HTMLElement;
  private emptyEl!: HTMLElement;
  private recordingBannerEl!: HTMLElement;
  private transportBadgeEl!: HTMLElement;
  private fpsBadgeEl!: HTMLElement;
  private treeToggleBtnEl!: HTMLButtonElement;
  private refreshTreeBtnEl!: HTMLButtonElement;
  private recordBtnEl!: HTMLButtonElement;
  private attachBtnEl!: HTMLButtonElement;
  private statusEl!: HTMLElement;

  private decoder: ScreenDecoder;
  private drag: DragState | null = null;
  private frameTimestamps: number[] = [];
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    root: HTMLElement,
    options: { canUpdateModelContext: boolean },
    callbacks: ScreenViewCallbacks,
  ) {
    this.root = root;
    this.canUpdateModelContext = options.canUpdateModelContext;
    this.canAttachToChat = options.canUpdateModelContext;
    this.callbacks = callbacks;

    this.buildDom();
    this.decoder = new ScreenDecoder(this.canvasEl, {
      onFrameRendered: ({ width, height, mode }) => {
        if (width > 0 && height > 0) {
          const changed = this.deviceWidth !== width || this.deviceHeight !== height;
          this.deviceWidth = width;
          this.deviceHeight = height;
          if (changed) {
            this.syncOverlayGeometry();
          }
        }
        this.emptyEl.hidden = true;
        this.recordFrameTick(mode);
      },
      onFallbackRequired: (reason) => {
        this.callbacks.onRequirePngFallback(reason);
      },
      onError: (msg) => {
        this.showStatus(msg, true);
      },
    });
  }

  /**
   * Updates active serial/package context and whether recording pause banner is shown.
   */
  setTarget(serial: string | null, packageName: string | null, recordingActive = false): void {
    const serialChanged = this.serial !== serial;
    this.serial = serial;
    this.packageName = packageName;
    this.setRecordingPaused(recordingActive);

    if (serialChanged) {
      this.decoder.reset();
      this.deviceWidth = 0;
      this.deviceHeight = 0;
      this.overlayNodes = [];
      this.frameTimestamps = [];
      this.renderOverlay();
      this.emptyEl.hidden = false;
      this.emptyEl.textContent = serial
        ? `Waiting for stream from ${serial}…`
        : 'Select a device in the Devices tab to start live screen mirroring.';
      this.updateFpsBadge();
    }
    this.updateButtonStates();
  }

  /**
   * Sets whether `updateModelContext` chat attachment button is visible.
   */
  setCapabilities(canUpdateModelContext: boolean): void {
    this.canAttachToChat = canUpdateModelContext;
    this.attachBtnEl.hidden = !canUpdateModelContext;
    this.updateButtonStates();
  }

  /**
   * Updates the transport badge (`H.264`, `PNG`, `Polling`, `Disconnected`).
   */
  setTransportMode(mode: TransportMode): void {
    this.transportMode = mode;
    const labels: Record<TransportMode, string> = {
      h264: 'H.264',
      png: 'PNG',
      polling: 'Polling',
      disconnected: 'Offline',
    };
    this.transportBadgeEl.textContent = labels[mode];
    this.transportBadgeEl.className = `badge ${
      mode === 'h264'
        ? 'badge-ok'
        : mode === 'png'
          ? 'badge-accent'
          : mode === 'polling'
            ? 'badge-warn'
            : 'badge-muted'
    }`;
    if (mode === 'disconnected') {
      this.frameTimestamps = [];
      this.updateFpsBadge();
    }
  }

  /**
   * Toggles the `"Recording in progress…"` paused banner and Record button state.
   */
  setRecordingPaused(paused: boolean): void {
    this.recordingPaused = paused;
    this.recordingBannerEl.hidden = !paused;
    this.recordBtnEl.textContent = paused ? 'Stop Rec' : 'Record';
    this.recordBtnEl.classList.toggle('is-recording', paused);
    if (paused) {
      this.frameTimestamps = [];
      this.updateFpsBadge();
    }
  }

  /**
   * Handles a `screen_meta` WebSocket control message.
   */
  handleScreenMeta(meta: ScreenMetaMessage): void {
    if (this.serial && meta.serial !== this.serial) return;
    if (this.recordingPaused) {
      this.setRecordingPaused(false);
    }
    this.setTransportMode(meta.mode);
    if (meta.width > 0 && meta.height > 0) {
      this.deviceWidth = meta.width;
      this.deviceHeight = meta.height;
      this.syncOverlayGeometry();
    }
    this.decoder.handleMeta(meta);
  }

  /**
   * Handles a binary WebSocket screen frame (`0x01` H.264 or `0x02` PNG).
   */
  handleBinaryFrame(data: ArrayBuffer | Uint8Array): void {
    this.decoder.handleBinaryFrame(data);
  }

  /**
   * Renders a base64 PNG frame from `app_screen_frame` polling fallback.
   */
  async handlePollingFrame(base64: string, width?: number, height?: number): Promise<void> {
    if (width && height) {
      this.deviceWidth = width;
      this.deviceHeight = height;
      this.syncOverlayGeometry();
    }
    this.setTransportMode('polling');
    await this.decoder.renderBase64Png(base64);
  }

  /**
   * Resets decoder resources when leaving the Screen tab.
   */
  deactivate(): void {
    this.decoder.reset();
    this.frameTimestamps = [];
    this.updateFpsBadge();
  }

  /**
   * Disposes observers and decoder instances on teardown.
   */
  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.decoder.dispose();
  }

  private buildDom(): void {
    this.root.textContent = '';
    const layout = document.createElement('div');
    layout.className = 'screen-layout';

    // Top telemetry + controls bar
    const topBar = document.createElement('div');
    topBar.className = 'screen-toolbar';

    const statusGroup = document.createElement('div');
    statusGroup.className = 'toolbar-group';
    this.transportBadgeEl = document.createElement('span');
    this.transportBadgeEl.className = 'badge badge-muted';
    this.transportBadgeEl.textContent = 'Offline';
    this.fpsBadgeEl = document.createElement('span');
    this.fpsBadgeEl.className = 'badge badge-muted mono';
    this.fpsBadgeEl.textContent = '-- fps';
    statusGroup.append(this.transportBadgeEl, this.fpsBadgeEl);

    const toolGroup = document.createElement('div');
    toolGroup.className = 'toolbar-group';

    this.treeToggleBtnEl = this.makeToolbarBtn('UI Tree', () => {
      void this.toggleUiTree();
    });
    this.refreshTreeBtnEl = this.makeToolbarBtn('Reload Tree', () => {
      void this.fetchUiTree();
    });
    this.refreshTreeBtnEl.hidden = true;

    const snapBtn = this.makeToolbarBtn('Screenshot', () => {
      void this.takeScreenshot();
    });

    this.recordBtnEl = this.makeToolbarBtn('Record', () => {
      void this.toggleRecording();
    });

    toolGroup.append(this.treeToggleBtnEl, this.refreshTreeBtnEl, snapBtn, this.recordBtnEl);

    this.attachBtnEl = document.createElement('button');
    this.attachBtnEl.type = 'button';
    this.attachBtnEl.className = 'btn btn-primary btn-xs';
    this.attachBtnEl.textContent = 'Attach Screen / UI Tree to Chat';
    this.attachBtnEl.hidden = !this.canUpdateModelContext;
    this.attachBtnEl.addEventListener('click', () => {
      void this.attachScreenAndTreeToChat();
    });
    toolGroup.appendChild(this.attachBtnEl);

    topBar.append(statusGroup, toolGroup);

    // Paused for recording banner
    this.recordingBannerEl = document.createElement('div');
    this.recordingBannerEl.className = 'recording-banner';
    this.recordingBannerEl.textContent = 'Recording in progress… Live screen stream is paused to free the hardware encoder.';
    this.recordingBannerEl.hidden = true;

    // Stage with canvas + aligned SVG overlay + ripple layer + tooltip
    this.stageEl = document.createElement('div');
    this.stageEl.className = 'screen-stage';

    this.canvasEl = document.createElement('canvas');
    this.canvasEl.className = 'screen-canvas';
    this.canvasEl.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.canvasEl.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.canvasEl.addEventListener('pointercancel', () => {
      this.drag = null;
    });

    this.overlaySvgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.overlaySvgEl.setAttribute('class', 'ui-overlay');
    this.overlaySvgEl.style.display = 'none';

    this.rippleLayerEl = document.createElement('div');
    this.rippleLayerEl.className = 'ripple-layer';

    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'overlay-tooltip mono';
    this.tooltipEl.hidden = true;

    this.emptyEl = document.createElement('div');
    this.emptyEl.className = 'screen-empty';
    this.emptyEl.textContent = 'Select a device in the Devices tab to start live screen mirroring.';

    this.stageEl.append(
      this.canvasEl,
      this.overlaySvgEl,
      this.rippleLayerEl,
      this.tooltipEl,
      this.emptyEl,
    );

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.syncOverlayGeometry();
      });
      this.resizeObserver.observe(this.stageEl);
    }

    // Bottom Android navigation bar
    const navBar = document.createElement('div');
    navBar.className = 'nav-toolbar';
    navBar.append(
      this.makeToolbarBtn('Back', () => void this.sendKey('BACK')),
      this.makeToolbarBtn('Home', () => void this.sendKey('HOME')),
      this.makeToolbarBtn('Recents', () => void this.sendKey('APP_SWITCH')),
      this.makeToolbarBtn('Power', () => void this.sendKey('POWER')),
    );

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'inline-status';
    this.statusEl.hidden = true;

    layout.append(topBar, this.recordingBannerEl, this.stageEl, navBar, this.statusEl);
    this.root.appendChild(layout);
  }

  private makeToolbarBtn(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-secondary btn-xs';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private updateButtonStates(): void {
    const disabled = !this.serial;
    this.treeToggleBtnEl.disabled = disabled;
    this.refreshTreeBtnEl.disabled = disabled;
    this.recordBtnEl.disabled = disabled;
    if (this.attachBtnEl) {
      this.attachBtnEl.disabled = disabled || !this.canAttachToChat;
    }
  }

  private recordFrameTick(mode: 'h264' | 'png' | 'polling'): void {
    this.setTransportMode(mode);
    const now = performance.now();
    this.frameTimestamps.push(now);
    const cutoff = now - 1000;
    while (this.frameTimestamps.length > 0 && this.frameTimestamps[0] < cutoff) {
      this.frameTimestamps.shift();
    }
    this.updateFpsBadge();
  }

  private updateFpsBadge(): void {
    const fps = this.frameTimestamps.length;
    this.fpsBadgeEl.textContent = fps > 0 ? `${fps} fps` : '-- fps';
  }

  private syncOverlayGeometry(): void {
    const rect = this.canvasEl.getBoundingClientRect();
    const box = computeContainedBox(rect.width, rect.height, this.deviceWidth, this.deviceHeight);
    if (!box || this.deviceWidth <= 0 || this.deviceHeight <= 0) {
      this.overlaySvgEl.style.display = 'none';
      return;
    }
    this.overlaySvgEl.setAttribute('viewBox', `0 0 ${this.deviceWidth} ${this.deviceHeight}`);
    this.overlaySvgEl.style.left = `${box.offsetX}px`;
    this.overlaySvgEl.style.top = `${box.offsetY}px`;
    this.overlaySvgEl.style.width = `${box.width}px`;
    this.overlaySvgEl.style.height = `${box.height}px`;
    this.overlaySvgEl.style.display = this.overlayEnabled ? 'block' : 'none';
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0 || !this.serial || this.deviceWidth <= 0 || this.deviceHeight <= 0) return;
    const rect = this.canvasEl.getBoundingClientRect();
    const point = canvasPointToDevicePoint(
      e.clientX,
      e.clientY,
      rect,
      this.deviceWidth,
      this.deviceHeight,
    );
    if (!point) return;

    this.drag = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startTime: performance.now(),
      startPoint: point,
    };
    try {
      this.canvasEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture failure in synthetic environments.
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (!this.drag || this.drag.pointerId !== e.pointerId) return;
    const drag = this.drag;
    this.drag = null;

    if (!this.serial || this.deviceWidth <= 0 || this.deviceHeight <= 0) return;
    const rect = this.canvasEl.getBoundingClientRect();
    const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);

    if (dist <= 12) {
      this.spawnRipple(e.clientX, e.clientY);
      void this.dispatchTap(drag.startPoint.x, drag.startPoint.y);
      return;
    }

    const endPoint = canvasPointToDevicePoint(
      e.clientX,
      e.clientY,
      rect,
      this.deviceWidth,
      this.deviceHeight,
      { clamp: true },
    );
    if (!endPoint) return;

    this.spawnRipple(e.clientX, e.clientY);
    const durationMs = Math.max(80, Math.min(2000, Math.round(performance.now() - drag.startTime)));
    void this.dispatchSwipe(
      drag.startPoint.x,
      drag.startPoint.y,
      endPoint.x,
      endPoint.y,
      durationMs,
    );
  }

  private spawnRipple(clientX: number, clientY: number): void {
    const stageRect = this.stageEl.getBoundingClientRect();
    const ripple = document.createElement('span');
    ripple.className = 'tap-ripple';
    ripple.style.left = `${clientX - stageRect.left}px`;
    ripple.style.top = `${clientY - stageRect.top}px`;
    this.rippleLayerEl.appendChild(ripple);
    setTimeout(() => {
      ripple.remove();
    }, 450);
  }

  private async dispatchTap(x: number, y: number): Promise<void> {
    if (!this.serial) return;
    const sent = this.callbacks.sendWsInput({
      type: 'input',
      serial: this.serial,
      action: 'tap',
      x,
      y,
    });
    if (!sent) {
      const res = await this.callbacks.callServerTool('app_device_action', {
        action: 'tap',
        serial: this.serial,
        x,
        y,
      });
      if (res.ok === false) {
        this.showStatus(String(res.message ?? res.error ?? 'Tap failed.'), true);
      }
    }
  }

  private async dispatchSwipe(
    x: number,
    y: number,
    x2: number,
    y2: number,
    durationMs: number,
  ): Promise<void> {
    if (!this.serial) return;
    const sent = this.callbacks.sendWsInput({
      type: 'input',
      serial: this.serial,
      action: 'swipe',
      x,
      y,
      x2,
      y2,
      durationMs,
    });
    if (!sent) {
      const res = await this.callbacks.callServerTool('app_device_action', {
        action: 'swipe',
        serial: this.serial,
        x,
        y,
        x2,
        y2,
        durationMs,
      });
      if (res.ok === false) {
        this.showStatus(String(res.message ?? res.error ?? 'Swipe failed.'), true);
      }
    }
  }

  private async sendKey(key: string): Promise<void> {
    if (!this.serial) {
      this.showStatus('Select a device first.', true);
      return;
    }
    const sent = this.callbacks.sendWsInput({
      type: 'input',
      serial: this.serial,
      action: 'key',
      key,
    });
    if (!sent) {
      const res = await this.callbacks.callServerTool('app_device_action', {
        action: 'key',
        serial: this.serial,
        key,
      });
      if (res.ok === false) {
        this.showStatus(String(res.message ?? res.error ?? `Key ${key} failed.`), true);
      }
    }
  }

  private async toggleUiTree(): Promise<void> {
    this.overlayEnabled = !this.overlayEnabled;
    this.treeToggleBtnEl.classList.toggle('is-active', this.overlayEnabled);
    this.refreshTreeBtnEl.hidden = !this.overlayEnabled;
    if (!this.overlayEnabled) {
      this.tooltipEl.hidden = true;
      this.syncOverlayGeometry();
      return;
    }
    await this.fetchUiTree();
  }

  private async fetchUiTree(): Promise<void> {
    if (!this.serial) return;
    try {
      const res = await this.callbacks.callServerTool('app_get_ui_tree', {
        serial: this.serial,
        ...(this.packageName ? { package: this.packageName } : {}),
      });
      if (res.ok === false) {
        this.showStatus(String(res.message ?? res.error ?? 'Failed to fetch UI tree.'), true);
        return;
      }
      this.overlayNodes = Array.isArray(res.nodes) ? (res.nodes as UiOverlayNode[]) : [];
      this.renderOverlay();
      this.syncOverlayGeometry();
      this.showStatus(`Loaded ${this.overlayNodes.length} UI nodes.`, false);
    } catch (err) {
      this.showStatus(err instanceof Error ? err.message : String(err), true);
    }
  }

  private renderOverlay(): void {
    this.overlaySvgEl.textContent = '';
    if (!this.overlayEnabled || this.overlayNodes.length === 0) return;

    const svgNs = 'http://www.w3.org/2000/svg';
    for (const node of this.overlayNodes) {
      const w = node.right - node.left;
      const h = node.bottom - node.top;
      if (w <= 0 || h <= 0) continue;

      const rect = document.createElementNS(svgNs, 'rect');
      rect.setAttribute('x', String(node.left));
      rect.setAttribute('y', String(node.top));
      rect.setAttribute('width', String(w));
      rect.setAttribute('height', String(h));
      rect.setAttribute(
        'class',
        `ui-node-rect${node.clickable ? ' is-clickable' : ''}${node.focused ? ' is-focused' : ''}`,
      );

      rect.addEventListener('mouseenter', (ev) => {
        this.showNodeTooltip(node, ev);
      });
      rect.addEventListener('mousemove', (ev) => {
        this.moveNodeTooltip(ev);
      });
      rect.addEventListener('mouseleave', () => {
        this.tooltipEl.hidden = true;
      });
      rect.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const cx = Math.floor((node.left + node.right) / 2);
        const cy = Math.floor((node.top + node.bottom) / 2);
        this.spawnRipple(ev.clientX, ev.clientY);
        void this.dispatchTap(cx, cy);
      });

      this.overlaySvgEl.appendChild(rect);
    }
  }

  private showNodeTooltip(node: UiOverlayNode, ev: MouseEvent): void {
    const parts = [
      node.className || 'Node',
      node.resourceId ? `#${node.resourceId}` : '',
      node.text ? `text=${JSON.stringify(node.text)}` : '',
      node.contentDesc ? `desc=${JSON.stringify(node.contentDesc)}` : '',
      `[${node.left},${node.top}][${node.right},${node.bottom}]`,
    ].filter(Boolean);
    this.tooltipEl.textContent = parts.join(' ');
    this.tooltipEl.hidden = false;
    this.moveNodeTooltip(ev);
  }

  private moveNodeTooltip(ev: MouseEvent): void {
    const stageRect = this.stageEl.getBoundingClientRect();
    const x = Math.min(stageRect.width - 180, Math.max(8, ev.clientX - stageRect.left + 10));
    const y = Math.max(8, ev.clientY - stageRect.top - 28);
    this.tooltipEl.style.left = `${x}px`;
    this.tooltipEl.style.top = `${y}px`;
  }

  private async takeScreenshot(): Promise<void> {
    if (!this.serial) return;
    try {
      const res = await this.callbacks.callServerTool('app_device_action', {
        action: 'screenshot',
        serial: this.serial,
      });
      if (res.ok === false) {
        this.showStatus(String(res.message ?? res.error ?? 'Screenshot failed.'), true);
        return;
      }
      const path = typeof res.path === 'string' ? res.path : '';
      const bytes = typeof res.bytes === 'number' ? res.bytes : 0;
      this.showStatus(`Screenshot saved (${bytes} bytes): ${path}`, false);
    } catch (err) {
      this.showStatus(err instanceof Error ? err.message : String(err), true);
    }
  }

  private async toggleRecording(): Promise<void> {
    if (!this.serial) return;
    const action = this.recordingPaused ? 'record_stop' : 'record_start';
    try {
      const res = await this.callbacks.callServerTool('app_device_action', {
        action,
        serial: this.serial,
        ...(this.packageName ? { package: this.packageName } : {}),
      });
      if (res.ok === false) {
        this.showStatus(String(res.message ?? res.error ?? 'Recording toggle failed.'), true);
        return;
      }
      const nextPaused = action === 'record_start';
      this.setRecordingPaused(nextPaused);
      this.callbacks.onRecordingStateChanged?.(nextPaused);
      const msg =
        typeof res.message === 'string' && res.message
          ? res.message
          : nextPaused
            ? 'Recording started.'
            : 'Recording stopped.';
      this.showStatus(msg, false);
    } catch (err) {
      this.showStatus(err instanceof Error ? err.message : String(err), true);
    }
  }

  private async attachScreenAndTreeToChat(): Promise<void> {
    if (!this.serial || !this.callbacks.onAttachToChat) return;
    try {
      const [shotRes, treeRes] = await Promise.all([
        this.callbacks.callServerTool('app_device_action', {
          action: 'screenshot',
          serial: this.serial,
        }),
        this.callbacks.callServerTool('app_get_ui_tree', {
          serial: this.serial,
          ...(this.packageName ? { package: this.packageName } : {}),
        }),
      ]);

      const lines = [
        `Android ADB Snapshot`,
        `Device: ${this.serial}`,
        `Package: ${typeof treeRes.package === 'string' ? treeRes.package : this.packageName ?? '(unknown)'}`,
      ];

      if (shotRes.ok !== false && typeof shotRes.path === 'string') {
        const bytes = typeof shotRes.bytes === 'number' ? shotRes.bytes : 0;
        lines.push(`Screenshot PNG: ${shotRes.path} (${bytes} bytes)`);
      } else {
        lines.push(`Screenshot: unavailable (${String(shotRes.message ?? shotRes.error ?? 'error')})`);
      }

      if (treeRes.ok !== false && typeof treeRes.summary === 'string') {
        const boundedSummary = treeRes.summary.slice(0, 6000);
        lines.push('', 'UI Hierarchy:', boundedSummary);
      } else {
        lines.push(`UI Tree: unavailable (${String(treeRes.message ?? treeRes.error ?? 'error')})`);
      }

      await this.callbacks.onAttachToChat(lines.join('\n'));
      this.showStatus('Screen snapshot & UI tree attached to chat context.', false);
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
