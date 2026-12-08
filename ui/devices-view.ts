import type { AppPanelState, CallServerToolFn } from './types.ts';

export type DevicesViewCallbacks = {
  callServerTool: CallServerToolFn;
  onRefreshState: () => Promise<void>;
  onSelectTarget: (target: { serial?: string; package?: string }) => Promise<void>;
  onStatus: (message: string, isError?: boolean) => void;
};

/**
 * Manages the Devices & Target App tab: live device selection, workspace Gradle variant
 * or global installed-package picker, and quick `app_device_action` controls.
 */
export class DevicesView {
  private readonly root: HTMLElement;
  private readonly callbacks: DevicesViewCallbacks;

  private state: AppPanelState = {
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

  private devicesListEl!: HTMLElement;
  private modeBadgeEl!: HTMLElement;
  private packageSelectEl!: HTMLSelectElement;
  private packageInputEl!: HTMLInputElement;
  private deployBtnEl!: HTMLButtonElement;
  private statusBannerEl!: HTMLElement;
  private actionButtons: HTMLButtonElement[] = [];
  private busy = false;

  constructor(root: HTMLElement, callbacks: DevicesViewCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.buildDom();
  }

  /**
   * Updates the rendered devices, variants/packages, and button enabled states.
   */
  setState(next: AppPanelState): void {
    this.state = next;
    this.render();
  }

  private buildDom(): void {
    this.root.textContent = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'devices-layout';

    // Section 1: Devices
    const devSection = document.createElement('section');
    devSection.className = 'panel-card';

    const devHeader = document.createElement('div');
    devHeader.className = 'section-header';
    const devTitle = document.createElement('h2');
    devTitle.textContent = 'Target Device';
    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'btn btn-secondary btn-sm';
    refreshBtn.textContent = 'Refresh';
    refreshBtn.addEventListener('click', () => {
      void this.runBusy(async () => {
        await this.callbacks.onRefreshState();
        this.showBanner('Devices refreshed.', false);
      });
    });
    devHeader.append(devTitle, refreshBtn);

    this.devicesListEl = document.createElement('div');
    this.devicesListEl.className = 'device-list';
    devSection.append(devHeader, this.devicesListEl);

    // Section 2: Package / Variant
    const pkgSection = document.createElement('section');
    pkgSection.className = 'panel-card';

    const pkgHeader = document.createElement('div');
    pkgHeader.className = 'section-header';
    const pkgTitle = document.createElement('h2');
    pkgTitle.textContent = 'Target Package';
    this.modeBadgeEl = document.createElement('span');
    this.modeBadgeEl.className = 'badge badge-muted';
    pkgHeader.append(pkgTitle, this.modeBadgeEl);

    const pkgSelectRow = document.createElement('div');
    pkgSelectRow.className = 'form-row';
    this.packageSelectEl = document.createElement('select');
    this.packageSelectEl.className = 'input-control';
    this.packageSelectEl.ariaLabel = 'Select target package';
    this.packageSelectEl.addEventListener('change', () => {
      const selected = this.packageSelectEl.value.trim();
      if (!selected) return;
      this.packageInputEl.value = selected;
      void this.runBusy(async () => {
        await this.callbacks.onSelectTarget({ package: selected });
        this.showBanner(`Target package set to ${selected}.`, false);
      });
    });
    pkgSelectRow.appendChild(this.packageSelectEl);

    const pkgManualRow = document.createElement('div');
    pkgManualRow.className = 'form-row';
    this.packageInputEl = document.createElement('input');
    this.packageInputEl.type = 'text';
    this.packageInputEl.className = 'input-control mono';
    this.packageInputEl.placeholder = 'com.example.app';
    this.packageInputEl.ariaLabel = 'Manual package ID';

    const applyPkgBtn = document.createElement('button');
    applyPkgBtn.type = 'button';
    applyPkgBtn.className = 'btn btn-secondary btn-sm';
    applyPkgBtn.textContent = 'Set';
    const submitPackage = () => {
      const pkg = this.packageInputEl.value.trim();
      if (!pkg) {
        this.showBanner('Enter a valid Android package ID.', true);
        return;
      }
      void this.runBusy(async () => {
        await this.callbacks.onSelectTarget({ package: pkg });
        this.showBanner(`Target package set to ${pkg}.`, false);
      });
    };
    applyPkgBtn.addEventListener('click', submitPackage);
    this.packageInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitPackage();
    });
    pkgManualRow.append(this.packageInputEl, applyPkgBtn);
    pkgSection.append(pkgHeader, pkgSelectRow, pkgManualRow);

    // Section 3: Quick Actions
    const actionsSection = document.createElement('section');
    actionsSection.className = 'panel-card';
    const actHeader = document.createElement('div');
    actHeader.className = 'section-header';
    const actTitle = document.createElement('h2');
    actTitle.textContent = 'Quick Actions';
    actHeader.appendChild(actTitle);

    const appGroup = this.createActionGroup('App Lifecycle', [
      this.makeActionButton('Launch', 'primary', () => this.invokeAction({ action: 'launch' }, 'App launched.')),
      this.makeActionButton('Force-Stop', 'danger', () => this.invokeAction({ action: 'stop' }, 'App stopped.')),
      (() => {
        this.deployBtnEl = this.makeActionButton('Deploy', 'secondary', () =>
          this.invokeAction({ action: 'deploy' }, 'APK deployed and launched.'),
        );
        return this.deployBtnEl;
      })(),
    ]);

    const screenGroup = this.createActionGroup('Screen & Orientation', [
      this.makeActionButton('Screen On', 'secondary', () =>
        this.invokeAction({ action: 'key', key: 'WAKEUP' }, 'Screen woken.'),
      ),
      this.makeActionButton('Screen Off', 'secondary', () =>
        this.invokeAction({ action: 'key', key: 'SLEEP' }, 'Screen turned off.'),
      ),
      this.makeActionButton('Unlock', 'secondary', () =>
        this.invokeAction({ action: 'key', key: 'MENU' }, 'Unlock key sent.'),
      ),
      this.makeActionButton('Stay Awake', 'secondary', () =>
        this.invokeAction({ action: 'set_screen', screen: { stayAwake: true } }, 'Stay awake enabled.'),
      ),
      this.makeActionButton('Auto-Rotate', 'secondary', () =>
        this.invokeAction({ action: 'set_screen', screen: { rotation: 'auto' } }, 'Rotation set to auto.'),
      ),
      this.makeActionButton('Portrait', 'secondary', () =>
        this.invokeAction({ action: 'set_screen', screen: { rotation: 'portrait' } }, 'Rotation locked to portrait.'),
      ),
      this.makeActionButton('Landscape', 'secondary', () =>
        this.invokeAction({ action: 'set_screen', screen: { rotation: 'landscape' } }, 'Rotation locked to landscape.'),
      ),
    ]);

    const radioGroup = this.createActionGroup('Connectivity & Restore', [
      this.makeActionButton('Wi-Fi On', 'secondary', () =>
        this.invokeAction({ action: 'set_connectivity', connectivity: { wifi: true } }, 'Wi-Fi enabled.'),
      ),
      this.makeActionButton('Wi-Fi Off', 'secondary', () =>
        this.invokeAction({ action: 'set_connectivity', connectivity: { wifi: false } }, 'Wi-Fi disabled.'),
      ),
      this.makeActionButton('Data On', 'secondary', () =>
        this.invokeAction({ action: 'set_connectivity', connectivity: { data: true } }, 'Mobile data enabled.'),
      ),
      this.makeActionButton('Data Off', 'secondary', () =>
        this.invokeAction({ action: 'set_connectivity', connectivity: { data: false } }, 'Mobile data disabled.'),
      ),
      this.makeActionButton('Restore State', 'secondary', () => this.restoreDeviceState()),
    ]);

    this.statusBannerEl = document.createElement('div');
    this.statusBannerEl.className = 'inline-status';
    this.statusBannerEl.hidden = true;

    actionsSection.append(actHeader, appGroup, screenGroup, radioGroup, this.statusBannerEl);
    wrapper.append(devSection, pkgSection, actionsSection);
    this.root.appendChild(wrapper);
  }

  private createActionGroup(label: string, buttons: HTMLButtonElement[]): HTMLElement {
    const group = document.createElement('div');
    group.className = 'action-group';
    const title = document.createElement('div');
    title.className = 'action-group-title';
    title.textContent = label;
    const grid = document.createElement('div');
    grid.className = 'action-grid';
    for (const btn of buttons) {
      grid.appendChild(btn);
    }
    group.append(title, grid);
    return group;
  }

  private makeActionButton(
    label: string,
    variant: 'primary' | 'secondary' | 'danger',
    onClick: () => Promise<void>,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn btn-${variant} btn-sm`;
    btn.textContent = label;
    btn.addEventListener('click', () => {
      void this.runBusy(onClick);
    });
    this.actionButtons.push(btn);
    return btn;
  }

  private render(): void {
    this.renderDevices();
    this.renderPackageSelector();
    this.updateActionStates();
  }

  private renderDevices(): void {
    this.devicesListEl.textContent = '';

    if (this.state.devices.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent =
        'No ADB devices detected. Connect a phone via USB debugging or start an emulator, then click Refresh.';
      this.devicesListEl.appendChild(empty);
      return;
    }

    for (const device of this.state.devices) {
      const card = document.createElement('button');
      card.type = 'button';
      const isSelected = device.serial === this.state.serial;
      card.className = `device-card${isSelected ? ' is-selected' : ''}`;
      card.addEventListener('click', () => {
        void this.runBusy(async () => {
          await this.callbacks.onSelectTarget({ serial: device.serial });
          this.showBanner(`Selected device ${device.serial}.`, false);
        });
      });

      const left = document.createElement('div');
      left.className = 'device-card-main';
      const serialEl = document.createElement('span');
      serialEl.className = 'device-serial mono';
      serialEl.textContent = device.serial;

      const metaEl = document.createElement('span');
      metaEl.className = 'device-meta';
      const metaParts = [device.model, device.product, device.device].filter(Boolean);
      metaEl.textContent = metaParts.join(' · ') || 'Android target';
      left.append(serialEl, metaEl);

      const badge = document.createElement('span');
      const stateClass =
        device.state === 'device'
          ? 'badge-ok'
          : device.state === 'unauthorized'
            ? 'badge-danger'
            : 'badge-warn';
      badge.className = `badge ${stateClass}`;
      badge.textContent = device.state;

      card.append(left, badge);
      this.devicesListEl.appendChild(card);
    }
  }

  private renderPackageSelector(): void {
    const isWorkspace = this.state.workspaceMode === 'workspace' && Boolean(this.state.workspace);
    if (isWorkspace && this.state.workspace) {
      const name = this.state.workspace.split(/[\\/]/).filter(Boolean).pop() ?? this.state.workspace;
      this.modeBadgeEl.textContent = `Workspace: ${name}`;
      this.modeBadgeEl.className = 'badge badge-accent';
    } else {
      this.modeBadgeEl.textContent = 'Global (No Workspace)';
      this.modeBadgeEl.className = 'badge badge-muted';
    }

    this.packageSelectEl.textContent = '';

    const options: Array<{ value: string; label: string }> = [];
    if (isWorkspace && this.state.variants.length > 0) {
      for (const variant of this.state.variants) {
        options.push({
          value: variant.applicationId,
          label: `${variant.name} (${variant.applicationId})`,
        });
      }
    } else if (this.state.installedPackages.length > 0) {
      for (const pkg of this.state.installedPackages) {
        options.push({ value: pkg, label: pkg });
      }
    }

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent =
      options.length > 0
        ? isWorkspace && this.state.variants.length > 0
          ? 'Select Gradle variant…'
          : 'Select installed 3rd-party app…'
        : isWorkspace
          ? 'No Gradle variants found — enter package below'
          : 'No installed 3rd-party packages listed';
    this.packageSelectEl.appendChild(placeholder);

    for (const item of options) {
      const opt = document.createElement('option');
      opt.value = item.value;
      opt.textContent = item.label;
      if (item.value === this.state.package) {
        opt.selected = true;
      }
      this.packageSelectEl.appendChild(opt);
    }

    if (this.state.package && document.activeElement !== this.packageInputEl) {
      this.packageInputEl.value = this.state.package;
    }
  }

  private updateActionStates(): void {
    const hasDevice = Boolean(this.state.serial);
    const hasWorkspace = this.state.workspaceMode === 'workspace' && Boolean(this.state.workspace);

    for (const btn of this.actionButtons) {
      if (btn === this.deployBtnEl) {
        btn.disabled = this.busy || !hasDevice || !hasWorkspace;
        btn.title = !hasWorkspace
          ? 'Deploy requires an active workspace with built APKs.'
          : !hasDevice
            ? 'Select a target device first.'
            : 'Install and launch the latest workspace debug APK.';
      } else {
        btn.disabled = this.busy || !hasDevice;
      }
    }
  }

  private async runBusy(fn: () => Promise<void>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.updateActionStates();
    try {
      await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.showBanner(msg, true);
    } finally {
      this.busy = false;
      this.updateActionStates();
    }
  }

  private async invokeAction(args: Record<string, unknown>, successText: string): Promise<void> {
    if (!this.state.serial) {
      this.showBanner('Select an authorized device first.', true);
      return;
    }
    const payload: Record<string, unknown> = {
      ...args,
      serial: this.state.serial,
      ...(this.state.package ? { package: this.state.package } : {}),
      ...(this.state.workspace ? { workspace: this.state.workspace } : {}),
    };
    const res = await this.callbacks.callServerTool('app_device_action', payload);
    if (res.ok === false) {
      const msg = typeof res.message === 'string' ? res.message : typeof res.error === 'string' ? res.error : 'Action failed.';
      this.showBanner(msg, true);
      return;
    }
    const msg = typeof res.message === 'string' && res.message ? res.message : successText;
    this.showBanner(msg, false);
    if (args.action === 'launch' || args.action === 'stop' || args.action === 'deploy') {
      await this.callbacks.onRefreshState();
    }
  }

  private async restoreDeviceState(): Promise<void> {
    if (!this.state.serial) {
      this.showBanner('Select an authorized device first.', true);
      return;
    }
    const screenRes = await this.callbacks.callServerTool('app_device_action', {
      action: 'set_screen',
      serial: this.state.serial,
      screen: { restore: true },
    });
    const connRes = await this.callbacks.callServerTool('app_device_action', {
      action: 'set_connectivity',
      serial: this.state.serial,
      connectivity: { restore: true },
    });
    const messages = [screenRes.message, connRes.message].filter(
      (item): item is string => typeof item === 'string' && item.length > 0,
    );
    const hasError = screenRes.ok === false || connRes.ok === false;
    this.showBanner(messages.join(' ') || 'Device state restored.', hasError);
  }

  private showBanner(message: string, isError: boolean): void {
    this.statusBannerEl.hidden = false;
    this.statusBannerEl.className = `inline-status ${isError ? 'is-error' : 'is-ok'}`;
    this.statusBannerEl.textContent = message;
    this.callbacks.onStatus(message, isError);
  }
}
