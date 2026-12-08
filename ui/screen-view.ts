import {
  describeOverlayNode,
  findBestNodeAtPoint,
  formatCommentsPayload,
  formatOverlayNodeTooltip,
  renderAnnotatedCanvas,
} from './comments.ts';
import { ScreenDecoder } from './decoder.ts';
import {
  canvasPointToDevicePoint,
  computeContainedBox,
  computeFrameMeanDiff,
  decodeBase64ToBytes,
  type DevicePoint,
} from './helpers.ts';
import type {
  CallServerToolFn,
  ScreenMetaMessage,
  TransportMode,
  UiComment,
  UiOverlayNode,
} from './types.ts';

export type ScreenViewCapabilities = {
  canUpdateModelContext: boolean;
  canSendMessage: boolean;
};

export type ScreenViewCallbacks = {
  callServerTool: CallServerToolFn;
  sendWsInput: (payload: Record<string, unknown>) => boolean;
  onAttachToChat?: (text: string) => Promise<void>;
  onSendCommentsToAgent?: (text: string) => Promise<void>;
  onRecordingStateChanged?: (active: boolean) => void;
  onRequirePngFallback: (reason: string) => void;
  onToggleTransportMode?: () => void;
  onStatus: (message: string, isError?: boolean) => void;
};

type DragState = {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startTime: number;
  startPoint: DevicePoint;
};

type CommentDraft = {
  editingId: number | null;
  x: number;
  y: number;
  node: UiOverlayNode | null;
  anchorClientX: number;
  anchorClientY: number;
};

/**
 * Manages the Live Screen & UI Tree tab: responsive WebCodecs/PNG `<canvas>`,
 * click-to-tap and drag-to-swipe input, nav toolbar, clickable SVG UI-tree overlay,
 * Figma-style UI element comment pins with annotated PNG export, recording banner,
 * and `updateModelContext` / `sendMessage` chat integration.
 */
export class ScreenView {
  private readonly root: HTMLElement;
  private readonly callbacks: ScreenViewCallbacks;

  private serial: string | null = null;
  private packageName: string | null = null;
  private deviceWidth = 0;
  private deviceHeight = 0;
  private displayWidth = 0;
  private displayHeight = 0;
  private treeWidth = 0;
  private treeHeight = 0;
  private renderedBoxWidth = 0;
  private hasPaintedFrame = false;
  private isActive = false;
  private transportMode: TransportMode = 'disconnected';
  private recordingPaused = false;
  private overlayEnabled = false;
  private commentMode = false;
  private overlayNodes: UiOverlayNode[] = [];
  private hoveredNode: UiOverlayNode | null = null;
  private comments: UiComment[] = [];
  private nextCommentId = 1;
  private highlightedCommentId: number | null = null;
  private commentDraft: CommentDraft | null = null;
  private isExportingComments = false;
  private canAttachToChat = false;
  private canSendMessage = false;

  private stageEl!: HTMLElement;
  private canvasEl!: HTMLCanvasElement;
  private overlaySvgEl!: SVGSVGElement;
  private hoverRectEl: SVGRectElement | null = null;
  private rippleLayerEl!: HTMLElement;
  private tooltipEl!: HTMLElement;
  private emptyEl!: HTMLElement;
  private popoverEl!: HTMLElement;
  private popoverTitleEl!: HTMLElement;
  private popoverTargetEl!: HTMLElement;
  private popoverTextareaEl!: HTMLTextAreaElement;
  private popoverCancelBtnEl!: HTMLButtonElement;
  private popoverPinBtnEl!: HTMLButtonElement;
  private popoverSendBtnEl!: HTMLButtonElement;
  private recordingBannerEl!: HTMLElement;
  private transportBadgeEl!: HTMLButtonElement;
  private fpsBadgeEl!: HTMLElement;
  private keyboardBadgeEl!: HTMLElement;
  private treeToggleBtnEl!: HTMLButtonElement;
  private commentToggleBtnEl!: HTMLButtonElement;
  private refreshTreeBtnEl!: HTMLButtonElement;
  private recordBtnEl!: HTMLButtonElement;
  private attachBtnEl!: HTMLButtonElement;
  private commentsTrayEl!: HTMLElement;
  private commentsListEl!: HTMLElement;
  private clearCommentsBtnEl!: HTMLButtonElement;
  private attachCommentsBtnEl!: HTMLButtonElement;
  private sendCommentsBtnEl!: HTMLButtonElement;
  private statusEl!: HTMLElement;

  private decoder: ScreenDecoder;
  private drag: DragState | null = null;
  private frameTimestamps: number[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private pendingTextBuffer = '';
  private pendingTextTimer: ReturnType<typeof setTimeout> | null = null;
  private uiTreeFetching = false;
  private uiTreeRefreshPending = false;
  private uiTreeRefreshTimer: ReturnType<typeof setTimeout> | null = null;
  private screenWatchTimer: ReturnType<typeof setInterval> | null = null;
  private screenSettleTimer: ReturnType<typeof setTimeout> | null = null;
  private screenSampleCanvas: HTMLCanvasElement | null = null;
  private lastScreenSample: Uint8ClampedArray | null = null;
  private screenDirtySinceLastTree = false;
  private lastHoverClient: { x: number; y: number } | null = null;
  private wheelDeltaAccum = 0;
  private wheelAnchor: { x: number; y: number } | null = null;
  private wheelFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly boundWindowKeyDown: (e: KeyboardEvent) => void;
  private readonly boundWindowPaste: (e: ClipboardEvent) => void;

  constructor(
    root: HTMLElement,
    options: { canUpdateModelContext: boolean; canSendMessage?: boolean },
    callbacks: ScreenViewCallbacks,
  ) {
    this.root = root;
    this.canAttachToChat = options.canUpdateModelContext;
    this.canSendMessage = Boolean(options.canSendMessage);
    this.callbacks = callbacks;
    this.boundWindowKeyDown = (e) => this.onWindowKeyDown(e);
    this.boundWindowPaste = (e) => this.onWindowPaste(e);

    this.buildDom();
    window.addEventListener('keydown', this.boundWindowKeyDown);
    window.addEventListener('paste', this.boundWindowPaste);
    this.decoder = new ScreenDecoder(this.canvasEl, {
      onFrameRendered: ({ width, height, mode }) => {
        this.hasPaintedFrame = true;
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
  setTarget(
    serial: string | null,
    packageName: string | null,
    recordingActive = false,
    displaySize: { width: number; height: number } | null = null,
  ): void {
    const serialChanged = this.serial !== serial;
    this.serial = serial;
    this.packageName = packageName;
    this.setRecordingPaused(recordingActive);
    if (displaySize && displaySize.width > 0 && displaySize.height > 0) {
      this.displayWidth = displaySize.width;
      this.displayHeight = displaySize.height;
    } else if (serialChanged) {
      this.displayWidth = 0;
      this.displayHeight = 0;
    }

    if (serialChanged) {
      this.stopUiTreeAutoSync();
      this.decoder.reset();
      this.hasPaintedFrame = false;
      this.deviceWidth = 0;
      this.deviceHeight = 0;
      this.treeWidth = 0;
      this.treeHeight = 0;
      this.overlayNodes = [];
      this.hoveredNode = null;
      this.comments = [];
      this.nextCommentId = 1;
      this.highlightedCommentId = null;
      this.closePopover();
      this.frameTimestamps = [];
      this.renderOverlay();
      this.syncOverlayGeometry();
      this.renderCommentsTray();
      this.emptyEl.hidden = false;
      this.emptyEl.textContent = serial
        ? `Waiting for stream from ${serial}…`
        : 'Select a device in the Devices tab to start live screen mirroring.';
      this.updateFpsBadge();
    }
    this.updateButtonStates();
  }

  /**
   * Sets whether `updateModelContext` and `sendMessage` chat actions are visible.
   */
  setCapabilities(caps: boolean | ScreenViewCapabilities): void {
    if (typeof caps === 'boolean') {
      this.canAttachToChat = caps;
    } else {
      this.canAttachToChat = caps.canUpdateModelContext;
      this.canSendMessage = caps.canSendMessage;
    }
    this.attachBtnEl.hidden = !this.canAttachToChat;
    this.updatePopoverButtons();
    this.renderCommentsTray();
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
    this.reconcileScreenWatcher();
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
   * Marks whether the Screen tab is currently visible (gates global keyboard capture).
   */
  setActive(active: boolean): void {
    this.isActive = active;
    this.updateKeyboardBadge();
  }

  /**
   * Resets decoder resources when leaving the Screen tab.
   */
  deactivate(): void {
    this.isActive = false;
    this.flushPendingText();
    this.stopUiTreeAutoSync();
    this.decoder.reset();
    this.hasPaintedFrame = false;
    this.frameTimestamps = [];
    this.updateFpsBadge();
    this.updateKeyboardBadge();
  }

  /**
   * Disposes observers and decoder instances on teardown.
   */
  dispose(): void {
    window.removeEventListener('keydown', this.boundWindowKeyDown);
    window.removeEventListener('paste', this.boundWindowPaste);
    this.clearPendingText();
    this.stopUiTreeAutoSync();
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
    this.transportBadgeEl = document.createElement('button');
    this.transportBadgeEl.type = 'button';
    this.transportBadgeEl.className = 'badge badge-muted';
    this.transportBadgeEl.textContent = 'Offline';
    this.transportBadgeEl.title = 'Click to toggle between H.264 and PNG stream mode';
    this.transportBadgeEl.style.cursor = 'pointer';
    this.transportBadgeEl.addEventListener('click', () => {
      this.callbacks.onToggleTransportMode?.();
    });
    this.fpsBadgeEl = document.createElement('span');
    this.fpsBadgeEl.className = 'badge badge-muted mono';
    this.fpsBadgeEl.textContent = '-- fps';
    this.keyboardBadgeEl = document.createElement('span');
    this.keyboardBadgeEl.className = 'badge badge-accent';
    this.keyboardBadgeEl.textContent = 'Keyboard active';
    this.keyboardBadgeEl.hidden = true;
    statusGroup.append(this.transportBadgeEl, this.fpsBadgeEl, this.keyboardBadgeEl);

    const toolGroup = document.createElement('div');
    toolGroup.className = 'toolbar-group';

    this.treeToggleBtnEl = this.makeToolbarBtn('UI Tree', () => {
      void this.toggleUiTree();
    });
    this.commentToggleBtnEl = this.makeToolbarBtn('Comment', () => {
      void this.toggleCommentMode();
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

    toolGroup.append(
      this.treeToggleBtnEl,
      this.commentToggleBtnEl,
      this.refreshTreeBtnEl,
      snapBtn,
      this.recordBtnEl,
    );

    this.attachBtnEl = document.createElement('button');
    this.attachBtnEl.type = 'button';
    this.attachBtnEl.className = 'btn btn-primary btn-xs';
    this.attachBtnEl.textContent = 'Attach Screen / UI Tree to Chat';
    this.attachBtnEl.hidden = !this.canAttachToChat;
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

    // Stage with canvas + aligned SVG overlay + ripple layer + tooltip + comment popover
    this.stageEl = document.createElement('div');
    this.stageEl.className = 'screen-stage';
    this.stageEl.addEventListener('pointermove', (e) => this.onStagePointerMove(e));
    this.stageEl.addEventListener('pointerleave', () => this.onStagePointerLeave());
    this.stageEl.addEventListener('wheel', (e) => this.onStageWheel(e), { passive: false });

    this.canvasEl = document.createElement('canvas');
    this.canvasEl.className = 'screen-canvas';
    this.canvasEl.tabIndex = 0;
    this.canvasEl.setAttribute('aria-label', 'Live Android screen (click to interact and type with keyboard)');
    this.canvasEl.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.canvasEl.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.canvasEl.addEventListener('pointercancel', () => {
      this.drag = null;
    });
    this.canvasEl.addEventListener('focus', () => {
      this.updateKeyboardBadge();
    });
    this.canvasEl.addEventListener('blur', () => {
      this.flushPendingText();
      this.updateKeyboardBadge();
    });

    this.overlaySvgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.overlaySvgEl.setAttribute('class', 'ui-overlay');
    this.overlaySvgEl.setAttribute('preserveAspectRatio', 'none');
    this.overlaySvgEl.style.display = 'none';

    this.rippleLayerEl = document.createElement('div');
    this.rippleLayerEl.className = 'ripple-layer';

    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'overlay-tooltip mono';
    this.tooltipEl.hidden = true;

    this.emptyEl = document.createElement('div');
    this.emptyEl.className = 'screen-empty';
    this.emptyEl.textContent = 'Select a device in the Devices tab to start live screen mirroring.';

    this.buildPopoverDom();

    this.stageEl.append(
      this.canvasEl,
      this.overlaySvgEl,
      this.rippleLayerEl,
      this.tooltipEl,
      this.popoverEl,
      this.emptyEl,
    );

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.syncOverlayGeometry();
        if (!this.popoverEl.hidden && this.commentDraft) {
          this.positionPopover(this.commentDraft.anchorClientX, this.commentDraft.anchorClientY);
        }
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

    // Pinned comments tray (visible below nav bar whenever comments exist)
    this.commentsTrayEl = document.createElement('div');
    this.commentsTrayEl.className = 'comments-tray';
    this.commentsTrayEl.hidden = true;

    this.commentsListEl = document.createElement('div');
    this.commentsListEl.className = 'comments-list';

    const trayActions = document.createElement('div');
    trayActions.className = 'comments-tray-actions';

    this.clearCommentsBtnEl = this.makeToolbarBtn('Clear', () => {
      this.clearComments();
    });

    this.attachCommentsBtnEl = document.createElement('button');
    this.attachCommentsBtnEl.type = 'button';
    this.attachCommentsBtnEl.className = 'btn btn-secondary btn-xs';
    this.attachCommentsBtnEl.hidden = !this.canAttachToChat;
    this.attachCommentsBtnEl.addEventListener('click', () => {
      void this.attachCommentsToChat();
    });

    this.sendCommentsBtnEl = document.createElement('button');
    this.sendCommentsBtnEl.type = 'button';
    this.sendCommentsBtnEl.className = 'btn btn-primary btn-xs';
    this.sendCommentsBtnEl.hidden = !this.canSendMessage;
    this.sendCommentsBtnEl.addEventListener('click', () => {
      void this.sendQueuedCommentsToAgent();
    });

    trayActions.append(this.clearCommentsBtnEl, this.attachCommentsBtnEl, this.sendCommentsBtnEl);
    this.commentsTrayEl.append(this.commentsListEl, trayActions);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'inline-status';
    this.statusEl.hidden = true;

    layout.append(
      topBar,
      this.recordingBannerEl,
      this.stageEl,
      navBar,
      this.commentsTrayEl,
      this.statusEl,
    );
    this.root.appendChild(layout);
  }

  private buildPopoverDom(): void {
    this.popoverEl = document.createElement('div');
    this.popoverEl.className = 'comment-popover';
    this.popoverEl.hidden = true;
    for (const evtName of ['pointerdown', 'pointerup', 'click', 'pointermove'] as const) {
      this.popoverEl.addEventListener(evtName, (e) => {
        e.stopPropagation();
        if (evtName === 'pointermove') {
          this.tooltipEl.hidden = true;
        }
      });
    }

    const header = document.createElement('div');
    header.className = 'comment-popover-header';
    this.popoverTitleEl = document.createElement('div');
    this.popoverTitleEl.className = 'comment-popover-title';
    this.popoverTargetEl = document.createElement('div');
    this.popoverTargetEl.className = 'comment-popover-target mono';
    header.append(this.popoverTitleEl, this.popoverTargetEl);

    this.popoverTextareaEl = document.createElement('textarea');
    this.popoverTextareaEl.className = 'input-control comment-popover-input';
    this.popoverTextareaEl.rows = 3;
    this.popoverTextareaEl.placeholder = 'Describe the UI change…';
    this.popoverTextareaEl.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.closePopover();
        return;
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        if (this.canSendMessage && this.callbacks.onSendCommentsToAgent) {
          e.preventDefault();
          void this.sendPopoverCommentNow();
        }
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.confirmPinPopover();
      }
    });

    const actions = document.createElement('div');
    actions.className = 'comment-popover-actions';

    this.popoverCancelBtnEl = this.makeToolbarBtn('Cancel', () => {
      this.closePopover();
    });

    const rightActions = document.createElement('div');
    rightActions.className = 'toolbar-group';

    this.popoverPinBtnEl = document.createElement('button');
    this.popoverPinBtnEl.type = 'button';
    this.popoverPinBtnEl.className = 'btn btn-secondary btn-xs';
    this.popoverPinBtnEl.textContent = 'Pin (#1)';
    this.popoverPinBtnEl.addEventListener('click', () => {
      this.confirmPinPopover();
    });

    this.popoverSendBtnEl = document.createElement('button');
    this.popoverSendBtnEl.type = 'button';
    this.popoverSendBtnEl.className = 'btn btn-primary btn-xs';
    this.popoverSendBtnEl.textContent = 'Send now';
    this.popoverSendBtnEl.hidden = !this.canSendMessage;
    this.popoverSendBtnEl.addEventListener('click', () => {
      void this.sendPopoverCommentNow();
    });

    rightActions.append(this.popoverPinBtnEl, this.popoverSendBtnEl);
    actions.append(this.popoverCancelBtnEl, rightActions);

    this.popoverEl.append(header, this.popoverTextareaEl, actions);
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
    this.commentToggleBtnEl.disabled = disabled;
    this.refreshTreeBtnEl.disabled = disabled;
    this.recordBtnEl.disabled = disabled;
    if (this.attachBtnEl) {
      this.attachBtnEl.disabled = disabled || !this.canAttachToChat;
    }
    this.updateTrayButtonStates();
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

  private getCoordSpace(): { width: number; height: number } {
    if (this.treeWidth > 0 && this.treeHeight > 0) {
      return { width: this.treeWidth, height: this.treeHeight };
    }
    if (this.displayWidth > 0 && this.displayHeight > 0) {
      const minDim = Math.min(this.displayWidth, this.displayHeight);
      const maxDim = Math.max(this.displayWidth, this.displayHeight);
      if (this.deviceWidth > 0 && this.deviceHeight > 0) {
        const isLandscape = this.deviceWidth > this.deviceHeight;
        return isLandscape ? { width: maxDim, height: minDim } : { width: minDim, height: maxDim };
      }
      return { width: this.displayWidth, height: this.displayHeight };
    }
    if (this.deviceWidth > 0 && this.deviceHeight > 0) {
      return { width: this.deviceWidth, height: this.deviceHeight };
    }
    return { width: 0, height: 0 };
  }

  private mapPointerToCoord(clientX: number, clientY: number, clamp = false): DevicePoint | null {
    const coord = this.getCoordSpace();
    if (coord.width <= 0 || coord.height <= 0) return null;
    const rect = this.canvasEl.getBoundingClientRect();
    return canvasPointToDevicePoint(clientX, clientY, rect, coord.width, coord.height, {
      clamp,
      renderedWidth: this.deviceWidth > 0 ? this.deviceWidth : coord.width,
      renderedHeight: this.deviceHeight > 0 ? this.deviceHeight : coord.height,
    });
  }

  private syncOverlayGeometry(): void {
    const coord = this.getCoordSpace();
    const aspectW = this.deviceWidth > 0 ? this.deviceWidth : coord.width;
    const aspectH = this.deviceHeight > 0 ? this.deviceHeight : coord.height;
    const rect = this.canvasEl.getBoundingClientRect();
    const box = computeContainedBox(rect.width, rect.height, aspectW, aspectH);
    const shouldShow = this.overlayEnabled || this.commentMode || this.comments.length > 0;
    if (!box || coord.width <= 0 || coord.height <= 0) {
      this.overlaySvgEl.style.display = 'none';
      return;
    }
    const prevWidth = this.renderedBoxWidth;
    this.renderedBoxWidth = box.width;
    this.overlaySvgEl.setAttribute('viewBox', `0 0 ${coord.width} ${coord.height}`);
    this.overlaySvgEl.style.left = `${box.offsetX}px`;
    this.overlaySvgEl.style.top = `${box.offsetY}px`;
    this.overlaySvgEl.style.width = `${box.width}px`;
    this.overlaySvgEl.style.height = `${box.height}px`;
    this.overlaySvgEl.style.display = shouldShow ? 'block' : 'none';
    if (this.comments.length > 0 && Math.abs(prevWidth - box.width) > 4) {
      this.renderOverlay();
    }
  }

  private onStagePointerMove(e: PointerEvent): void {
    if (!this.commentMode || !this.serial) return;
    if (!this.popoverEl.hidden && this.popoverEl.contains(e.target as Node)) {
      this.tooltipEl.hidden = true;
      return;
    }
    this.lastHoverClient = { x: e.clientX, y: e.clientY };
    const pt = this.mapPointerToCoord(e.clientX, e.clientY, false);
    if (!pt) {
      if (this.hoveredNode !== null) {
        this.hoveredNode = null;
        this.updateCommentHoverSvg();
      }
      this.tooltipEl.hidden = true;
      return;
    }

    const best = findBestNodeAtPoint(this.overlayNodes, pt.x, pt.y);
    if (best !== this.hoveredNode) {
      this.hoveredNode = best;
      this.updateCommentHoverSvg();
    }
    if (best) {
      this.tooltipEl.textContent = formatOverlayNodeTooltip(best);
      this.tooltipEl.hidden = false;
      this.moveNodeTooltip(e);
    } else {
      this.tooltipEl.hidden = true;
    }
  }

  private onStagePointerLeave(): void {
    this.lastHoverClient = null;
    if (this.hoveredNode !== null) {
      this.hoveredNode = null;
      this.updateCommentHoverSvg();
    }
    if (this.commentMode) {
      this.tooltipEl.hidden = true;
    }
  }

  private onStageWheel(e: WheelEvent): void {
    if (!this.serial || !this.popoverEl.hidden) return;
    if (!Number.isFinite(e.deltaY) || Math.abs(e.deltaY) < 2) return;
    const pt = this.mapPointerToCoord(e.clientX, e.clientY, false);
    if (!pt) return;

    e.preventDefault();
    this.wheelDeltaAccum += e.deltaY;
    this.wheelAnchor = pt;
    if (this.wheelFlushTimer) return;

    this.wheelFlushTimer = setTimeout(() => {
      this.wheelFlushTimer = null;
      const delta = this.wheelDeltaAccum;
      const anchor = this.wheelAnchor;
      this.wheelDeltaAccum = 0;
      this.wheelAnchor = null;
      if (!anchor || !this.serial || Math.abs(delta) < 2) return;

      const coord = this.getCoordSpace();
      if (coord.width <= 0 || coord.height <= 0) return;
      const travel = Math.round(Math.min(coord.height * 0.45, Math.max(coord.height * 0.14, Math.abs(delta) * 2.2)));
      // Scrolling down (positive deltaY) swipes finger upward (startY -> smaller endY).
      const dir = delta > 0 ? -1 : 1;
      const startX = Math.max(16, Math.min(coord.width - 16, anchor.x));
      const startY = Math.max(Math.round(coord.height * 0.25), Math.min(Math.round(coord.height * 0.75), anchor.y));
      const endY = Math.max(16, Math.min(coord.height - 16, startY + dir * travel));
      if (Math.abs(endY - startY) < 10) return;
      void this.dispatchSwipe(startX, startY, startX, endY, 220);
    }, 140);
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0 || !this.serial) return;
    const point = this.mapPointerToCoord(e.clientX, e.clientY, false);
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

    if (!this.serial) return;

    if (this.commentMode) {
      const pt = this.mapPointerToCoord(e.clientX, e.clientY, true);
      if (!pt) return;
      const node = findBestNodeAtPoint(this.overlayNodes, pt.x, pt.y);
      this.openPopoverForNewComment(pt.x, pt.y, node, e.clientX, e.clientY);
      return;
    }

    const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);

    if (dist <= 12) {
      this.focusCanvasForKeyboard();
      this.spawnRipple(e.clientX, e.clientY);
      void this.dispatchTap(drag.startPoint.x, drag.startPoint.y);
      return;
    }

    const endPoint = this.mapPointerToCoord(e.clientX, e.clientY, true);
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
    this.scheduleUiTreeRefresh(500);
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
    this.scheduleUiTreeRefresh(550);
  }

  private async sendKey(key: string): Promise<void> {
    if (!this.serial) {
      this.showStatus('Select a device first.', true);
      return;
    }
    this.flushPendingText();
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
    this.scheduleUiTreeRefresh(500);
  }

  private async dispatchText(text: string): Promise<void> {
    if (!this.serial || !text) return;
    const sent = this.callbacks.sendWsInput({
      type: 'input',
      serial: this.serial,
      action: 'text',
      text,
    });
    if (!sent) {
      const res = await this.callbacks.callServerTool('app_device_action', {
        action: 'text',
        serial: this.serial,
        text,
      });
      if (res.ok === false) {
        this.showStatus(String(res.message ?? res.error ?? 'Text input failed.'), true);
      }
    }
  }

  private focusCanvasForKeyboard(): void {
    if (this.commentMode || !this.popoverEl.hidden) return;
    try {
      this.canvasEl.focus({ preventScroll: true });
    } catch {
      this.canvasEl.focus();
    }
    this.updateKeyboardBadge();
  }

  private updateKeyboardBadge(): void {
    if (!this.keyboardBadgeEl) return;
    const active =
      this.isActive &&
      Boolean(this.serial) &&
      !this.commentMode &&
      this.popoverEl.hidden &&
      !this.isEditableFocused();
    this.keyboardBadgeEl.hidden = !active;
  }

  private isEditableFocused(): boolean {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return (el as HTMLElement).isContentEditable === true;
  }

  private onWindowKeyDown(e: KeyboardEvent): void {
    if (!this.isActive || this.isEditableFocused()) return;
    this.onCanvasKeyDown(e);
  }

  private onWindowPaste(e: ClipboardEvent): void {
    if (!this.isActive || this.isEditableFocused()) return;
    this.onCanvasPaste(e);
  }

  private clearPendingText(): void {
    if (this.pendingTextTimer) {
      clearTimeout(this.pendingTextTimer);
      this.pendingTextTimer = null;
    }
    this.pendingTextBuffer = '';
  }

  private flushPendingText(): void {
    if (this.pendingTextTimer) {
      clearTimeout(this.pendingTextTimer);
      this.pendingTextTimer = null;
    }
    const text = this.pendingTextBuffer;
    this.pendingTextBuffer = '';
    if (text && this.serial) {
      void this.dispatchText(text);
    }
  }

  private onCanvasKeyDown(e: KeyboardEvent): void {
    if (!this.serial || this.commentMode || !this.popoverEl.hidden) return;
    if (e.isComposing || e.key === 'Dead' || e.key === 'Process') return;

    // Allow browser clipboard paste shortcut (handled in onCanvasPaste).
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'v') {
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    const specialKeys: Record<string, string> = {
      Backspace: 'DEL',
      Delete: 'FORWARD_DEL',
      Enter: 'ENTER',
      Tab: 'TAB',
      Escape: 'BACK',
      ArrowUp: 'DPAD_UP',
      ArrowDown: 'DPAD_DOWN',
      ArrowLeft: 'DPAD_LEFT',
      ArrowRight: 'DPAD_RIGHT',
      Home: 'MOVE_HOME',
      End: 'MOVE_END',
    };

    const mappedKey = specialKeys[e.key];
    if (mappedKey) {
      e.preventDefault();
      void this.sendKey(mappedKey);
      return;
    }

    if (e.key.length === 1) {
      e.preventDefault();
      this.pendingTextBuffer += e.key;
      if (this.pendingTextBuffer.length >= 64) {
        this.flushPendingText();
        return;
      }
      if (this.pendingTextTimer) {
        clearTimeout(this.pendingTextTimer);
      }
      this.pendingTextTimer = setTimeout(() => {
        this.flushPendingText();
      }, 60);
    }
  }

  private onCanvasPaste(e: ClipboardEvent): void {
    if (!this.serial || this.commentMode || !this.popoverEl.hidden) return;
    const raw = e.clipboardData?.getData('text') ?? '';
    if (!raw) return;
    e.preventDefault();
    this.flushPendingText();
    const cleaned = raw.replace(/\r?\n/g, ' ');
    for (let i = 0; i < cleaned.length; i += 400) {
      const chunk = cleaned.slice(i, i + 400);
      if (chunk) {
        void this.dispatchText(chunk);
      }
    }
  }

  private async toggleUiTree(): Promise<void> {
    this.overlayEnabled = !this.overlayEnabled;
    this.treeToggleBtnEl.classList.toggle('is-active', this.overlayEnabled);
    this.refreshTreeBtnEl.hidden = !(this.overlayEnabled || this.commentMode);
    if (!this.overlayEnabled) {
      this.tooltipEl.hidden = true;
      this.renderOverlay();
      this.syncOverlayGeometry();
      this.reconcileScreenWatcher();
      return;
    }
    this.reconcileScreenWatcher();
    await this.fetchUiTree();
  }

  private async toggleCommentMode(): Promise<void> {
    this.commentMode = !this.commentMode;
    if (this.commentMode) {
      this.flushPendingText();
    }
    this.commentToggleBtnEl.classList.toggle('is-active', this.commentMode);
    this.stageEl.classList.toggle('is-comment-mode', this.commentMode);
    this.refreshTreeBtnEl.hidden = !(this.overlayEnabled || this.commentMode);
    this.updateKeyboardBadge();

    if (!this.commentMode) {
      this.hoveredNode = null;
      this.tooltipEl.hidden = true;
      this.closePopover();
      this.renderOverlay();
      this.syncOverlayGeometry();
      this.reconcileScreenWatcher();
      return;
    }

    this.renderOverlay();
    this.syncOverlayGeometry();
    this.reconcileScreenWatcher();
    if (this.serial) {
      await this.fetchUiTree();
    }
  }

  private stopUiTreeAutoSync(): void {
    if (this.uiTreeRefreshTimer) {
      clearTimeout(this.uiTreeRefreshTimer);
      this.uiTreeRefreshTimer = null;
    }
    if (this.screenWatchTimer) {
      clearInterval(this.screenWatchTimer);
      this.screenWatchTimer = null;
    }
    if (this.screenSettleTimer) {
      clearTimeout(this.screenSettleTimer);
      this.screenSettleTimer = null;
    }
    if (this.wheelFlushTimer) {
      clearTimeout(this.wheelFlushTimer);
      this.wheelFlushTimer = null;
    }
    this.wheelDeltaAccum = 0;
    this.wheelAnchor = null;
    this.lastScreenSample = null;
    this.screenDirtySinceLastTree = false;
    this.uiTreeRefreshPending = false;
  }

  private reconcileScreenWatcher(): void {
    const active = (this.overlayEnabled || this.commentMode) && Boolean(this.serial);
    if (!active) {
      if (this.screenWatchTimer) {
        clearInterval(this.screenWatchTimer);
        this.screenWatchTimer = null;
      }
      if (this.screenSettleTimer) {
        clearTimeout(this.screenSettleTimer);
        this.screenSettleTimer = null;
      }
      this.lastScreenSample = null;
      this.screenDirtySinceLastTree = false;
      return;
    }
    if (this.screenWatchTimer) return;
    this.lastScreenSample = this.captureScreenSample();
    this.screenWatchTimer = setInterval(() => {
      this.pollScreenMotion();
    }, 350);
  }

  private captureScreenSample(): Uint8ClampedArray | null {
    if (!this.hasPaintedFrame || this.canvasEl.width <= 0 || this.canvasEl.height <= 0) {
      return null;
    }
    if (!this.screenSampleCanvas) {
      this.screenSampleCanvas = document.createElement('canvas');
      this.screenSampleCanvas.width = 16;
      this.screenSampleCanvas.height = 28;
    }
    const ctx = this.screenSampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    try {
      ctx.drawImage(this.canvasEl, 0, 0, 16, 28);
      return ctx.getImageData(0, 0, 16, 28).data;
    } catch {
      return null;
    }
  }

  private pollScreenMotion(): void {
    if (!(this.overlayEnabled || this.commentMode) || !this.serial || !this.popoverEl.hidden || this.recordingPaused) {
      return;
    }
    const current = this.captureScreenSample();
    if (!current) return;
    if (!this.lastScreenSample) {
      this.lastScreenSample = current;
      return;
    }
    const diff = computeFrameMeanDiff(this.lastScreenSample, current);
    this.lastScreenSample = current;

    if (diff > 6) {
      this.screenDirtySinceLastTree = true;
      if (this.screenSettleTimer) {
        clearTimeout(this.screenSettleTimer);
      }
      this.screenSettleTimer = setTimeout(() => {
        this.screenSettleTimer = null;
        if (this.screenDirtySinceLastTree && (this.overlayEnabled || this.commentMode) && this.popoverEl.hidden) {
          this.screenDirtySinceLastTree = false;
          void this.fetchUiTree({ silent: true });
        }
      }, 450);
    }
  }

  private scheduleUiTreeRefresh(delayMs: number): void {
    if (!(this.overlayEnabled || this.commentMode) || !this.serial) return;
    if (this.uiTreeRefreshTimer) {
      clearTimeout(this.uiTreeRefreshTimer);
    }
    this.uiTreeRefreshTimer = setTimeout(() => {
      this.uiTreeRefreshTimer = null;
      if ((this.overlayEnabled || this.commentMode) && this.popoverEl.hidden) {
        void this.fetchUiTree({ silent: true });
      }
    }, delayMs);
  }

  private async fetchUiTree(options: { silent?: boolean } = {}): Promise<void> {
    if (!this.serial) return;
    if (this.uiTreeFetching) {
      this.uiTreeRefreshPending = true;
      return;
    }
    this.uiTreeFetching = true;
    const prevBtnLabel = this.refreshTreeBtnEl.textContent;
    this.refreshTreeBtnEl.textContent = 'Syncing…';
    try {
      const res = await this.callbacks.callServerTool('app_get_ui_tree', {
        serial: this.serial,
        ...(this.packageName ? { package: this.packageName } : {}),
      });
      if (res.ok === false) {
        if (!options.silent) {
          this.showStatus(String(res.message ?? res.error ?? 'Failed to fetch UI tree.'), true);
        }
        return;
      }
      this.overlayNodes = Array.isArray(res.nodes) ? (res.nodes as UiOverlayNode[]) : [];
      if (typeof res.width === 'number' && res.width > 0 && typeof res.height === 'number' && res.height > 0) {
        this.treeWidth = res.width;
        this.treeHeight = res.height;
      } else if (this.overlayNodes.length > 0) {
        const maxRight = Math.max(...this.overlayNodes.map((n) => n.right));
        const maxBottom = Math.max(...this.overlayNodes.map((n) => n.bottom));
        if (maxRight > this.deviceWidth || maxBottom > this.deviceHeight) {
          this.treeWidth = maxRight;
          this.treeHeight = maxBottom;
        }
      }
      this.lastScreenSample = this.captureScreenSample();
      this.screenDirtySinceLastTree = false;
      this.renderOverlay();
      this.syncOverlayGeometry();

      // Re-evaluate hover highlight at the current cursor position after scroll/resync.
      if (this.commentMode && this.lastHoverClient && this.popoverEl.hidden) {
        const pt = this.mapPointerToCoord(this.lastHoverClient.x, this.lastHoverClient.y, false);
        const best = pt ? findBestNodeAtPoint(this.overlayNodes, pt.x, pt.y) : null;
        this.hoveredNode = best;
        this.updateCommentHoverSvg();
        if (best) {
          this.tooltipEl.textContent = formatOverlayNodeTooltip(best);
          this.tooltipEl.hidden = false;
        } else {
          this.tooltipEl.hidden = true;
        }
      }

      if (!options.silent) {
        this.showStatus(`Loaded ${this.overlayNodes.length} UI nodes.`, false);
      }
    } catch (err) {
      if (!options.silent) {
        this.showStatus(err instanceof Error ? err.message : String(err), true);
      }
    } finally {
      this.uiTreeFetching = false;
      this.refreshTreeBtnEl.textContent = prevBtnLabel || 'Reload Tree';
      if (this.uiTreeRefreshPending) {
        this.uiTreeRefreshPending = false;
        if ((this.overlayEnabled || this.commentMode) && this.serial && this.popoverEl.hidden) {
          void this.fetchUiTree({ silent: true });
        }
      }
    }
  }

  private renderOverlay(): void {
    this.overlaySvgEl.textContent = '';
    this.hoverRectEl = null;

    const svgNs = 'http://www.w3.org/2000/svg';

    if (this.overlayEnabled && this.overlayNodes.length > 0) {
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
          `ui-node-rect${this.commentMode ? '' : ' is-interactive'}${node.clickable ? ' is-clickable' : ''}${node.focused ? ' is-focused' : ''}`,
        );

        if (!this.commentMode) {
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
            this.focusCanvasForKeyboard();
            this.spawnRipple(ev.clientX, ev.clientY);
            void this.dispatchTap(cx, cy);
          });
        }

        this.overlaySvgEl.appendChild(rect);
      }
    }

    if (this.commentMode) {
      const hoverRect = document.createElementNS(svgNs, 'rect');
      hoverRect.setAttribute('class', 'comment-hover-rect');
      hoverRect.style.display = 'none';
      this.hoverRectEl = hoverRect;
      this.overlaySvgEl.appendChild(hoverRect);
      this.updateCommentHoverSvg();
    }

    if (this.comments.length > 0) {
      const coord = this.getCoordSpace();
      const coordW = coord.width || 1080;
      const coordH = coord.height || 2400;
      const unit = coordW / Math.max(120, this.renderedBoxWidth || 300);
      const pillH = Math.max(18 * unit, 18);
      const fontSize = Math.max(11 * unit, 11);
      const margin = 4 * unit;

      for (const comment of this.comments) {
        const group = document.createElementNS(svgNs, 'g');
        group.setAttribute(
          'class',
          `comment-pin-group${this.highlightedCommentId === comment.id ? ' is-highlighted' : ''}`,
        );
        group.setAttribute('data-comment-id', String(comment.id));

        let anchorX: number;
        let anchorY: number;

        if (comment.node && comment.node.right > comment.node.left && comment.node.bottom > comment.node.top) {
          const boxRect = document.createElementNS(svgNs, 'rect');
          boxRect.setAttribute('x', String(comment.node.left));
          boxRect.setAttribute('y', String(comment.node.top));
          boxRect.setAttribute('width', String(comment.node.right - comment.node.left));
          boxRect.setAttribute('height', String(comment.node.bottom - comment.node.top));
          boxRect.setAttribute('class', 'comment-pin-rect');
          group.appendChild(boxRect);

          anchorX = comment.node.left;
          anchorY = comment.node.top - pillH * 0.55;
        } else {
          const pointRing = document.createElementNS(svgNs, 'circle');
          pointRing.setAttribute('cx', String(comment.x));
          pointRing.setAttribute('cy', String(comment.y));
          pointRing.setAttribute('r', String(9 * unit));
          pointRing.setAttribute('class', 'comment-pin-point');
          group.appendChild(pointRing);

          anchorX = comment.x + 6 * unit;
          anchorY = comment.y - pillH * 0.85;
        }

        const label = `#${comment.id}`;
        const pillW = Math.max(pillH, (label.length * 7.2 + 12) * unit);
        const pillX = Math.max(margin, Math.min(coordW - pillW - margin, anchorX));
        const pillY = Math.max(margin, Math.min(coordH - pillH - margin, anchorY));

        const badgeGroup = document.createElementNS(svgNs, 'g');
        badgeGroup.setAttribute('class', 'comment-pin-badge');

        const pillRect = document.createElementNS(svgNs, 'rect');
        pillRect.setAttribute('x', String(pillX));
        pillRect.setAttribute('y', String(pillY));
        pillRect.setAttribute('width', String(pillW));
        pillRect.setAttribute('height', String(pillH));
        pillRect.setAttribute('rx', String(pillH / 2));
        pillRect.setAttribute('ry', String(pillH / 2));
        pillRect.setAttribute('class', 'comment-pin-pill');

        const pillText = document.createElementNS(svgNs, 'text');
        pillText.setAttribute('x', String(pillX + pillW / 2));
        pillText.setAttribute('y', String(pillY + pillH / 2));
        pillText.setAttribute('font-size', String(fontSize));
        pillText.setAttribute('class', 'comment-pin-label');
        pillText.textContent = label;

        badgeGroup.append(pillRect, pillText);
        badgeGroup.addEventListener('pointerdown', (ev) => ev.stopPropagation());
        badgeGroup.addEventListener('pointerup', (ev) => ev.stopPropagation());
        badgeGroup.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.openPopoverForEditComment(comment, ev.clientX, ev.clientY);
        });

        group.appendChild(badgeGroup);
        this.overlaySvgEl.appendChild(group);
      }
    }
  }

  private updateCommentHoverSvg(): void {
    if (!this.hoverRectEl) return;
    const node = this.hoveredNode;
    if (!node || !this.commentMode) {
      this.hoverRectEl.style.display = 'none';
      return;
    }
    const w = node.right - node.left;
    const h = node.bottom - node.top;
    if (w <= 0 || h <= 0) {
      this.hoverRectEl.style.display = 'none';
      return;
    }
    this.hoverRectEl.setAttribute('x', String(node.left));
    this.hoverRectEl.setAttribute('y', String(node.top));
    this.hoverRectEl.setAttribute('width', String(w));
    this.hoverRectEl.setAttribute('height', String(h));
    this.hoverRectEl.style.display = 'block';
  }

  private showNodeTooltip(node: UiOverlayNode, ev: MouseEvent): void {
    this.tooltipEl.textContent = formatOverlayNodeTooltip(node);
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

  private openPopoverForNewComment(
    x: number,
    y: number,
    node: UiOverlayNode | null,
    clientX: number,
    clientY: number,
  ): void {
    this.commentDraft = {
      editingId: null,
      x,
      y,
      node,
      anchorClientX: clientX,
      anchorClientY: clientY,
    };
    const nextNum = this.nextCommentId;
    this.popoverTitleEl.textContent = `Comment #${nextNum}`;
    this.popoverTargetEl.textContent = node
      ? `${describeOverlayNode(node)} [${node.left},${node.top}][${node.right},${node.bottom}]`
      : `Point (${x}, ${y})`;
    this.popoverTextareaEl.value = '';
    this.popoverPinBtnEl.textContent = `Pin (#${nextNum})`;
    this.updatePopoverButtons();
    this.popoverEl.hidden = false;
    this.tooltipEl.hidden = true;
    this.positionPopover(clientX, clientY);
    queueMicrotask(() => this.popoverTextareaEl.focus());
  }

  private openPopoverForEditComment(comment: UiComment, clientX?: number, clientY?: number): void {
    const fallbackPt = this.clientPointForComment(comment);
    const anchorX = clientX ?? fallbackPt.clientX;
    const anchorY = clientY ?? fallbackPt.clientY;
    this.commentDraft = {
      editingId: comment.id,
      x: comment.x,
      y: comment.y,
      node: comment.node,
      anchorClientX: anchorX,
      anchorClientY: anchorY,
    };
    this.popoverTitleEl.textContent = `Edit comment #${comment.id}`;
    this.popoverTargetEl.textContent = comment.node
      ? `${describeOverlayNode(comment.node)} [${comment.node.left},${comment.node.top}][${comment.node.right},${comment.node.bottom}]`
      : `Point (${comment.x}, ${comment.y})`;
    this.popoverTextareaEl.value = comment.text;
    this.popoverPinBtnEl.textContent = `Save (#${comment.id})`;
    this.updatePopoverButtons();
    this.popoverEl.hidden = false;
    this.tooltipEl.hidden = true;
    this.positionPopover(anchorX, anchorY);
    queueMicrotask(() => {
      this.popoverTextareaEl.focus();
      this.popoverTextareaEl.select();
    });
  }

  private clientPointForComment(comment: UiComment): { clientX: number; clientY: number } {
    const stageRect = this.stageEl.getBoundingClientRect();
    const coord = this.getCoordSpace();
    const aspectW = this.deviceWidth > 0 ? this.deviceWidth : coord.width;
    const aspectH = this.deviceHeight > 0 ? this.deviceHeight : coord.height;
    const box = computeContainedBox(stageRect.width, stageRect.height, aspectW, aspectH);
    if (!box || coord.width <= 0 || coord.height <= 0) {
      return { clientX: stageRect.left + stageRect.width / 2, clientY: stageRect.top + 40 };
    }
    const targetX = comment.node ? Math.floor((comment.node.left + comment.node.right) / 2) : comment.x;
    const targetY = comment.node ? comment.node.top : comment.y;
    return {
      clientX: stageRect.left + box.offsetX + (targetX / coord.width) * box.width,
      clientY: stageRect.top + box.offsetY + (targetY / coord.height) * box.height,
    };
  }

  private positionPopover(clientX: number, clientY: number): void {
    const stageRect = this.stageEl.getBoundingClientRect();
    const stageW = this.stageEl.clientWidth || stageRect.width;
    const stageH = this.stageEl.clientHeight || stageRect.height;
    const popW = this.popoverEl.offsetWidth || Math.min(260, Math.max(180, stageW - 16));
    const popH = this.popoverEl.offsetHeight || 150;
    const relX = clientX - stageRect.left;
    const relY = clientY - stageRect.top;

    let left = relX + 10;
    if (left + popW + 8 > stageW) {
      left = relX - popW - 10;
    }
    left = Math.max(8, Math.min(Math.max(8, stageW - popW - 8), left));

    let top = relY + 10;
    if (top + popH + 8 > stageH) {
      top = relY - popH - 10;
    }
    top = Math.max(8, Math.min(Math.max(8, stageH - popH - 8), top));

    this.popoverEl.style.left = `${left}px`;
    this.popoverEl.style.top = `${top}px`;
  }

  private closePopover(): void {
    this.commentDraft = null;
    this.popoverEl.hidden = true;
    this.popoverTextareaEl.value = '';
  }

  private updatePopoverButtons(): void {
    const canSend = this.canSendMessage && Boolean(this.callbacks.onSendCommentsToAgent);
    this.popoverSendBtnEl.hidden = !canSend;
    const busy = this.isExportingComments;
    this.popoverCancelBtnEl.disabled = busy;
    this.popoverPinBtnEl.disabled = busy;
    this.popoverSendBtnEl.disabled = busy || !this.serial;
  }

  private confirmPinPopover(): void {
    if (!this.commentDraft || this.isExportingComments) return;
    const text = this.popoverTextareaEl.value.trim();
    if (!text) {
      this.popoverTextareaEl.focus();
      return;
    }

    if (this.commentDraft.editingId !== null) {
      const targetId = this.commentDraft.editingId;
      this.comments = this.comments.map((c) => (c.id === targetId ? { ...c, text } : c));
      this.closePopover();
      this.renderOverlay();
      this.syncOverlayGeometry();
      this.renderCommentsTray();
      this.showStatus(`Updated comment #${targetId}.`, false);
      return;
    }

    const newComment: UiComment = {
      id: this.nextCommentId++,
      text,
      x: this.commentDraft.x,
      y: this.commentDraft.y,
      node: this.commentDraft.node,
    };
    this.comments = [...this.comments, newComment];
    this.closePopover();
    this.renderOverlay();
    this.syncOverlayGeometry();
    this.renderCommentsTray();
    this.showStatus(`Pinned comment #${newComment.id}.`, false);
  }

  private async sendPopoverCommentNow(): Promise<void> {
    if (!this.commentDraft || !this.serial || !this.callbacks.onSendCommentsToAgent || this.isExportingComments) {
      return;
    }
    const text = this.popoverTextareaEl.value.trim();
    if (!text) {
      this.popoverTextareaEl.focus();
      return;
    }

    const editingId = this.commentDraft.editingId;
    const commentToSend: UiComment = {
      id: editingId ?? this.nextCommentId,
      text,
      x: this.commentDraft.x,
      y: this.commentDraft.y,
      node: this.commentDraft.node,
    };

    this.isExportingComments = true;
    this.updatePopoverButtons();
    this.updateTrayButtonStates();

    try {
      const shotInfo = await this.exportAnnotatedScreenshot([commentToSend]);
      const payload = formatCommentsPayload({
        serial: this.serial,
        packageName: this.packageName,
        ...shotInfo,
        comments: [commentToSend],
      });
      await this.callbacks.onSendCommentsToAgent(payload);

      if (editingId !== null) {
        this.comments = this.comments.filter((c) => c.id !== editingId);
        if (this.comments.length === 0) {
          this.nextCommentId = 1;
        }
      }
      this.closePopover();
      this.renderOverlay();
      this.syncOverlayGeometry();
      this.renderCommentsTray();
      this.showStatus(`Sent comment #${commentToSend.id} to agent.`, false);
    } catch (err) {
      this.showStatus(err instanceof Error ? err.message : String(err), true);
    } finally {
      this.isExportingComments = false;
      this.updatePopoverButtons();
      this.updateTrayButtonStates();
    }
  }

  private renderCommentsTray(): void {
    const count = this.comments.length;
    this.commentsTrayEl.hidden = count === 0;
    this.commentsListEl.textContent = '';

    if (count === 0) {
      this.updateTrayButtonStates();
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const comment of this.comments) {
      const row = document.createElement('div');
      row.className = 'comment-item';
      row.addEventListener('click', () => {
        this.openPopoverForEditComment(comment);
      });
      row.addEventListener('mouseenter', () => {
        this.setHighlightedComment(comment.id);
      });
      row.addEventListener('mouseleave', () => {
        this.setHighlightedComment(null);
      });

      const badge = document.createElement('span');
      badge.className = 'comment-num-badge mono';
      badge.textContent = `#${comment.id}`;

      const body = document.createElement('div');
      body.className = 'comment-item-body';

      const target = document.createElement('div');
      target.className = 'comment-item-target mono';
      target.textContent = describeOverlayNode(comment.node, { x: comment.x, y: comment.y });

      const textEl = document.createElement('div');
      textEl.className = 'comment-item-text';
      textEl.textContent = comment.text;

      body.append(target, textEl);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'comment-delete-btn';
      delBtn.textContent = '×';
      delBtn.title = `Delete comment #${comment.id}`;
      delBtn.ariaLabel = `Delete comment #${comment.id}`;
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteComment(comment.id);
      });

      row.append(badge, body, delBtn);
      fragment.appendChild(row);
    }
    this.commentsListEl.appendChild(fragment);

    this.attachCommentsBtnEl.textContent = `Attach (${count})`;
    this.attachCommentsBtnEl.hidden = !this.canAttachToChat;
    this.sendCommentsBtnEl.textContent = `Send to Agent (${count})`;
    this.sendCommentsBtnEl.hidden = !this.canSendMessage;
    this.updateTrayButtonStates();
  }

  private updateTrayButtonStates(): void {
    const empty = this.comments.length === 0;
    const busy = this.isExportingComments;
    this.clearCommentsBtnEl.disabled = empty || busy;
    this.attachCommentsBtnEl.disabled = empty || busy || !this.serial || !this.canAttachToChat;
    this.sendCommentsBtnEl.disabled =
      empty || busy || !this.serial || !this.canSendMessage || !this.callbacks.onSendCommentsToAgent;
  }

  private setHighlightedComment(commentId: number | null): void {
    this.highlightedCommentId = commentId;
    for (const el of this.overlaySvgEl.querySelectorAll('.comment-pin-group')) {
      const idAttr = Number(el.getAttribute('data-comment-id'));
      el.classList.toggle('is-highlighted', commentId !== null && idAttr === commentId);
    }
  }

  private deleteComment(commentId: number): void {
    if (this.commentDraft?.editingId === commentId) {
      this.closePopover();
    }
    this.comments = this.comments.filter((c) => c.id !== commentId);
    if (this.comments.length === 0) {
      this.nextCommentId = 1;
    }
    if (this.highlightedCommentId === commentId) {
      this.highlightedCommentId = null;
    }
    this.renderOverlay();
    this.syncOverlayGeometry();
    this.renderCommentsTray();
  }

  private clearComments(): void {
    this.comments = [];
    this.nextCommentId = 1;
    this.highlightedCommentId = null;
    this.closePopover();
    this.renderOverlay();
    this.syncOverlayGeometry();
    this.renderCommentsTray();
  }

  private async exportAnnotatedScreenshot(comments: readonly UiComment[]): Promise<{
    annotatedPath?: string;
    annotatedBytes?: number;
    rawPath?: string;
    rawBytes?: number;
  }> {
    if (!this.serial) return {};

    let bitmapToClose: ImageBitmap | null = null;
    try {
      let source: CanvasImageSource | null = null;
      let sourceWidth = 0;
      let sourceHeight = 0;

      if (this.hasPaintedFrame && this.canvasEl.width > 0 && this.canvasEl.height > 0) {
        source = this.canvasEl;
        sourceWidth = this.canvasEl.width;
        sourceHeight = this.canvasEl.height;
      } else {
        const frameRes = await this.callbacks.callServerTool('app_screen_frame', {
          serial: this.serial,
        });
        if (frameRes.ok !== false && typeof frameRes.dataBase64 === 'string' && frameRes.dataBase64) {
          const bytes = decodeBase64ToBytes(frameRes.dataBase64);
          const blob = new Blob([bytes.buffer], { type: 'image/png' });
          if (typeof createImageBitmap === 'function') {
            bitmapToClose = await createImageBitmap(blob);
            source = bitmapToClose;
            sourceWidth = bitmapToClose.width;
            sourceHeight = bitmapToClose.height;
          } else {
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = () => reject(new Error('Failed to decode fallback PNG frame.'));
              el.src = `data:image/png;base64,${frameRes.dataBase64}`;
            });
            source = img;
            sourceWidth = img.naturalWidth;
            sourceHeight = img.naturalHeight;
          }
          if (this.deviceWidth === 0 && sourceWidth > 0 && sourceHeight > 0) {
            this.deviceWidth = sourceWidth;
            this.deviceHeight = sourceHeight;
            this.syncOverlayGeometry();
          }
        }
      }

      if (source && sourceWidth > 0 && sourceHeight > 0) {
        const coord = this.getCoordSpace();
        const dataUrl = renderAnnotatedCanvas({
          source,
          sourceWidth,
          sourceHeight,
          coordWidth: coord.width || sourceWidth,
          coordHeight: coord.height || sourceHeight,
          comments,
        });
        const saveRes = await this.callbacks.callServerTool('app_save_annotated_screenshot', {
          pngBase64: dataUrl,
          serial: this.serial,
        });
        if (saveRes.ok !== false && typeof saveRes.path === 'string') {
          return {
            annotatedPath: saveRes.path,
            annotatedBytes: typeof saveRes.bytes === 'number' ? saveRes.bytes : 0,
          };
        }
      }
    } catch {
      // Fall back cleanly to raw device screenshot below.
    } finally {
      if (bitmapToClose) {
        bitmapToClose.close();
      }
    }

    const rawRes = await this.callbacks.callServerTool('app_device_action', {
      action: 'screenshot',
      serial: this.serial,
    });
    if (rawRes.ok !== false && typeof rawRes.path === 'string') {
      return {
        rawPath: rawRes.path,
        rawBytes: typeof rawRes.bytes === 'number' ? rawRes.bytes : 0,
      };
    }
    return {};
  }

  private async attachCommentsToChat(): Promise<void> {
    if (!this.serial || !this.callbacks.onAttachToChat || this.comments.length === 0 || this.isExportingComments) {
      return;
    }
    this.isExportingComments = true;
    this.updateTrayButtonStates();
    this.updatePopoverButtons();
    try {
      const shotInfo = await this.exportAnnotatedScreenshot(this.comments);
      const payload = formatCommentsPayload({
        serial: this.serial,
        packageName: this.packageName,
        ...shotInfo,
        comments: this.comments,
      });
      await this.callbacks.onAttachToChat(payload);
      this.showStatus(`Attached ${this.comments.length} comment(s) to chat context.`, false);
    } catch (err) {
      this.showStatus(err instanceof Error ? err.message : String(err), true);
    } finally {
      this.isExportingComments = false;
      this.updateTrayButtonStates();
      this.updatePopoverButtons();
    }
  }

  private async sendQueuedCommentsToAgent(): Promise<void> {
    if (
      !this.serial ||
      !this.callbacks.onSendCommentsToAgent ||
      this.comments.length === 0 ||
      this.isExportingComments
    ) {
      return;
    }
    const count = this.comments.length;
    this.isExportingComments = true;
    this.updateTrayButtonStates();
    this.updatePopoverButtons();
    try {
      const shotInfo = await this.exportAnnotatedScreenshot(this.comments);
      const payload = formatCommentsPayload({
        serial: this.serial,
        packageName: this.packageName,
        ...shotInfo,
        comments: this.comments,
      });
      await this.callbacks.onSendCommentsToAgent(payload);
      this.clearComments();
      this.showStatus(`Sent ${count} comment(s) with annotated screenshot to agent.`, false);
    } catch (err) {
      this.showStatus(err instanceof Error ? err.message : String(err), true);
    } finally {
      this.isExportingComments = false;
      this.updateTrayButtonStates();
      this.updatePopoverButtons();
    }
  }

  private showStatus(message: string, isError: boolean): void {
    this.statusEl.hidden = false;
    this.statusEl.className = `inline-status ${isError ? 'is-error' : 'is-ok'}`;
    this.statusEl.textContent = message;
    this.callbacks.onStatus(message, isError);
  }
}
