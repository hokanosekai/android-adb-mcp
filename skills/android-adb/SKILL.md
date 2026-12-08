---
name: android-adb
description: Use when discovering Android devices/emulators, streaming or filtering logcat, inspecting UI hierarchy or screenshots, tapping/swiping UI elements, deploying debug APKs, reading private app files via run-as, managing device state/demo mode, or recording device screens via Android ADB MCP.
---

# Android ADB (`android-adb`)

Use the `android-adb` MCP server tools (and interactive side panel) for safe, bounded Android debugging without raw `adb` shell commands.

## 1. Open the Live Side Panel (`adb_open_panel`)

- Call `adb_open_panel` with optional `tab` (`"devices"`, `"screen"`, or `"logs"`), `serial`, `package`, and `workspace` to open the live MCP App panel in the side pane (`aux_pane`) or full-page sidebar (`global`).
- Switching tabs inside the panel lazily subscribes only to the active stream (`screen` H.264/PNG or `logs` live logcat) and tears down subprocesses immediately when closed.

## 2. Device Discovery & Diagnostics

- **List connected devices:** `adb_list_devices` returns authorized devices, emulators, Wi-Fi targets, and unauthorized/offline states.
- **Inspect device properties:** `adb_inspect_device` reads model and Android SDK/release version.
- **Inspect app state:** `adb_inspect_app` checks whether `package` is installed, its active PID, and its resolved launcher activity.
- **Read device status:** `adb_device_status` returns battery, screen lock/awake/rotation, Wi-Fi/mobile data, `/data` free space, and device epoch in one read-only call.
- **Wait for reconnect:** `adb_wait_device` polls up to `timeoutMs` (8 s per call; re-call while `pending: true`).
- When multiple devices are authorized, always pass `serial` explicitly.

## 3. Live & Snapshot Logcat

- **Snapshot:** `adb_logcat` returns recent lines filtered by app PID (`pidFilter: true` by default; set `pidFilter: false` for native/other-process logs), `level` (`V`/`D`/`I`/`W`/`E`/`F`), `tag`, or `tags` filterspecs (e.g. `["MyApp:V", "AndroidRuntime:E", "*:S"]`).
- **Wait for pattern:** `adb_logcat_wait` polls snapshots until `pattern` (regex) matches or `timeoutMs` expires (up to 120 s total, 8 s per call).
- **Continuous follow:** `adb_logcat_follow` with `action: "start"`, then `action: "read"` (up to 500 lines), and `action: "stop"` when finished.
- **Clear buffers:** `adb_clear_logcat` clears logcat buffers (always prompts for confirmation).

## 4. UI Inspection & Interaction

- **Inspect UI hierarchy:** `adb_get_ui_tree` dumps the foreground app's UI tree (`class`, `id`, `text`, `desc`, `bounds`, and `center=(x,y)`), with optional regex `filter`.
- **Capture screenshot:** `adb_capture_screen` saves a local temp PNG (and optional scaled preview) and returns `{ path, bytes }` — inspect the file rather than requesting inline base64.
- **Tap & wait by element:** Prefer `adb_tap_element` (matches `text`, `desc`, or `id`) and `adb_wait_for` (supports `gone: true`) over raw coordinates.
- **Direct input:** `adb_tap`, `adb_swipe` (`direction` or `x1/y1/x2/y2`), `adb_input_text` (`transliterate: true` for accents), and `adb_key` (`BACK`, `HOME`, `ENTER`, `ESCAPE`, `APP_SWITCH`, etc.).
- Agent input tools enforce foreground focus on the target `package` unless `allowSystemUi: true` is explicitly approved.

## 5. Safe APK Deployment & App Files

- **Build-then-deploy loop:** `adb_deploy` discovers debug APKs under `<module>/build/outputs/apk/debug/*.apk` in the workspace (or uses `apk`), installs with `adb install -r`, clears logcat, launches the app, and optionally starts `adb_logcat_follow`. Never runs Gradle.
- **Install specific APK:** `adb_install_apk` installs an APK strictly contained inside the canonical workspace root (rejects path traversal and escaping symlinks; supports `allowTestOnly: true`).
- **App lifecycle:** `adb_launch_app` and `adb_stop_app` (`am force-stop`).
- **Private app files (`run-as`):** `adb_list_app_files`, `adb_read_app_file` (text), and `adb_pull_app_file` (binary/SQLite with `-wal`/`-shm` sidecars) are strictly confined to `files/`, `cache/`, `databases/`, `shared_prefs/`, `no_backup/`, and `code_cache/`.
- **Process telemetry:** `adb_app_process` reads PID, RSS, threads, `dumpsys meminfo`, and `/data` free space.

## 6. Device State, Demo Mode & Recording

- **Screen & connectivity:** `adb_set_screen` (`stayAwake`, `rotation`) and `adb_set_connectivity` (`wifi`, `data`) track initial values and restore them on `restore: true` or server exit.
- **Clean status bar:** `adb_demo_mode` (`action: "enter"` / `"exit"`) sets SystemUI demo mode and restores `sysui_demo_allowed` on exit.
- **Recording:** Prefer `adb_scrcpy_record` / `adb_scrcpy_record_start` / `adb_scrcpy_record_stop` (uses host `scrcpy`, works when device `screenrecord` is missing), or `adb_screenrecord` / `adb_screenrecord_start` / `adb_screenrecord_stop`. Active WS live-screen previews automatically pause during recording to avoid hardware H.264 encoder contention and resume on stop.
