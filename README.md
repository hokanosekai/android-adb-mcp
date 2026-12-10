# Android ADB MCP (`android-adb-mcp`)

[![Mentioned in Awesome Antigravity Plugins](https://img.shields.io/badge/Awesome-Antigravity%20Plugins-6366f1?logo=google&logoColor=white)](https://github.com/biTQ-m/awesome-antigravity-plugins)

Hardened Android ADB MCP server, embedded localhost WebSocket streamer, interactive MCP App side panel (`scrcpy` H.264 / WebCodecs + live logcat), and Antigravity `PreToolUse` safety plugin.

---

## Features

- **35 agent-visible MCP tools** (+ 7 app-only UI tools) covering device discovery, diagnostics, logcat snapshot/follow/wait, UI hierarchy inspection, screenshots, element-targeted interactions, safe APK install/deploy, `run-as` private app files, device state/demo mode, and `screenrecord`/`scrcpy` video recording.
- **Interactive MCP App Side Panel (`ui://android-adb/app.html`):**
  - **Devices tab:** Live USB/emulator/Wi-Fi device picker, Gradle variant or installed third-party package selector (including workspace-free global sidebar mode), Launch / Force-Stop / Deploy / Screen & Connectivity controls.
  - **Live Screen tab:** 30–60 fps H.264 streaming via `scrcpy-server` + Chromium WebCodecs `VideoDecoder` on `<canvas>`, automatic `adb exec-out screencap -p` PNG fallback, and `callServerTool` polling fallback. Supports direct click-to-tap, drag-to-swipe, hardware navigation keys, toggleable SVG UI-tree bounds overlay, Figma-style **Comment** mode (hover to inspect the smallest enclosing element, pin numbered `#1`/`#2` feedback badges, and export a locally saved annotated PNG + structured UI hierarchy path via `sendMessage` or `updateModelContext`), and capability-gated **"Attach Screen / UI Tree to Chat"**.
  - **Live Logcat tab:** Real-time pushed `adb logcat -v threadtime` stream with bounded ring buffer, level/tag/regex filtering, pause/clear/auto-scroll controls, and capability-gated **"Send Logs to Agent"**.
- **Defense-in-Depth Safety:**
  - **No generic `adb shell` tool** — every operation uses bounded argv arrays with explicit `-s <serial>`.
  - **Foreground focus enforcement** on agent UI input/recording tools (unless `allowSystemUi: true` is explicitly confirmed).
  - **Canonical workspace-root APK containment** on `adb_install_apk` / `adb_deploy` (rejects path traversal and escaping symlinks).
  - **`run-as` path confinement** on `adb_list_app_files`, `adb_read_app_file`, and `adb_pull_app_file`.
  - **Secret redaction** (`Bearer`, JWTs, API keys, cookies, Basic auth, PEM blocks, passwords) applied to every stdout, stderr, logcat line, UI tree dump, and error before truncation.
  - **`PreToolUse` Hook (`dist/pre-tool-use.js`):** Classifies `run_command` shell commands (including invoked `.sh` scripts) and gates mutating `adb_*` MCP tools (`ask` / `force_ask` / `deny`).
- **Zero-Install Pre-Bundled `dist/`:** Self-contained `dist/server.js`, `dist/pre-tool-use.js`, and `dist/app.html` committed to the repository — no `node_modules` needed at install time.

---

## Architecture

```mermaid
flowchart LR
  subgraph Host["Antigravity / MCP Host"]
    Agent["Agent / Model"]
    Hook["PreToolUse Hook\n(dist/pre-tool-use.js)"]
    UI["MCP App Side Panel\n(ui://android-adb/app.html)\nWebCodecs + Logcat + Controls"]
  end

  subgraph Server["Single Process: dist/server.js (Bun)"]
    MCP["MCP Stdio Server\n(35 agent tools + 7 app tools + ui:// resource)"]
    Core["Core ADB Modules\n(diagnostics, logcat, ui-tree, controls,\ndeploy, app-files, device-state, scrcpy, redact)"]
    WS["Embedded WS Server\n127.0.0.1:ephemeral + 256-bit token\n(refcounted streams)"]
  end

  subgraph Device["Android Device / Emulator"]
    ADB["adb -s serial"]
    Scrcpy["scrcpy-server (H.264)\nor screencap (PNG)"]
    Logcat["adb logcat -v threadtime"]
  end

  Agent -->|"run_command / adb_* tools"| Hook
  Hook -->|"allow / ask / force_ask / deny"| MCP
  UI <-->|"ext-apps App Bridge\n(callServerTool, sendMessage, updateModelContext)"| MCP
  UI <-->|"WS binary H.264/PNG + JSON logcat/input"| WS
  MCP --> Core
  WS --> Core
  Core --> ADB
  WS --> Scrcpy
  WS --> Logcat
```

---

## Requirements

- **Bun** `>= 1.2`
- **Android Platform Tools (`adb`)** available on `PATH` (or configured via `ADB_PATH`)
- **Optional:** `scrcpy` + `scrcpy-server` (for 30–60 fps H.264 live screen streaming and `adb_scrcpy_record*`; falls back automatically to `adb exec-out screencap -p` PNG streaming when unavailable)
- **Optional:** `ffprobe` (for MP4 duration metadata on `adb_scrcpy_record*`) and ImageMagick `magick`/`convert` (for scaled preview images on `adb_capture_screen`)

---

## Installation

### Antigravity Plugin (GitHub or Local)

Install directly from GitHub in Antigravity's Plugin Manager using:

```text
https://github.com/hokanosekai/android-adb-mcp
```

Or install locally from a cloned checkout:

```bash
git clone https://github.com/hokanosekai/android-adb-mcp
cd android-adb-mcp
make install-plugin
```

`make install-plugin` copies `plugin.json`, `mcp_config.json`, `hooks.json`, `README.md`, `LICENSE`, `assets/`, `rules/`, `skills/`, and `dist/` into `~/.gemini/config/plugins/android-adb/` with zero `node_modules`.

### Generic MCP Clients (Stdio)

Point any MCP-compatible client at the pre-bundled server:

```json
{
  "mcpServers": {
    "android-adb": {
      "command": "bun",
      "args": [
        "/path/to/android-adb-mcp/dist/server.js",
        "--data-dir",
        "/path/to/data-dir"
      ]
    }
  }
}
```

When `ADB_SKIP_INTERNAL_CONFIRM` is unset (e.g. outside Antigravity's `PreToolUse` hook), mutating tools use MCP `elicitation/create` when supported by the client, alongside MCP tool `annotations` and foreground/workspace guards.

---

## Configuration & Environment Variables

| Variable / Flag | Default | Description |
|---|---|---|
| `--data-dir <path>` / `ADB_DATA_DIR` | `$XDG_DATA_HOME/android-adb-mcp` or `~/.local/share/android-adb-mcp` | Directory for persistent target selection (`store.json`). |
| `--workspace <path>` / `ADB_WORKSPACE` | *(auto via MCP `roots/list` or `cwd` markers)* | Fallback workspace root for Gradle variant discovery and APK containment. |
| `ADB_PATH` | `adb` | Path to the `adb` binary. |
| `ADB_DEFAULT_SERIAL` | *(empty)* | Preferred default device serial when multiple devices are connected. |
| `ADB_LOGCAT_LINES` | `200` (max `5000`) | Default line count for `adb_logcat` snapshots. |
| `ADB_OUTPUT_MAX_CHARS` | `8000` (max `1000000`) | Maximum character cap for bounded tool text output. |
| `ADB_APP_ID_OVERRIDE` | *(empty)* | Override resolved `applicationId` when Gradle build files use dynamic IDs. |
| `SCRCPY_SERVER_PATH` | *(auto-discovered)* | Explicit path to `scrcpy-server` for live H.264 panel streaming. |
| `ADB_APP_HTML` | *(bundled `dist/app.html`)* | Optional override path for the MCP App panel HTML bundle. |
| `ADB_SKIP_INTERNAL_CONFIRM` | `false` (`1` in `mcp_config.json`) | Skip internal elicitation prompts when an external `PreToolUse` hook handles user confirmation. |

---

## Tool Reference (35 Agent Tools)

### Panel & Discovery

| Tool | Mode | Description |
|---|---|---|
| `adb_open_panel` | Read-only | Open the interactive Android ADB panel (`devices`, `screen`, `logs`) in `aux_pane` or `global`. |
| `adb_list_devices` | Read-only | List connected Android devices/emulators and their ADB states. |
| `adb_inspect_device` | Read-only | Read device model and Android version / SDK level. |
| `adb_inspect_app` | Read-only | Check package installation status, active PID, and launcher activity. |
| `adb_device_status` | Read-only | Read battery, screen state/rotation, Wi-Fi/mobile data, `/data` free space, and epoch. |
| `adb_app_process` | Read-only | Read app PID, RSS, threads, `dumpsys meminfo`, and `/data` free space. |
| `adb_wait_device` | Read-only | Wait until a serial becomes authorized (8 s per call, up to 120 s total). |

### Logcat

| Tool | Mode | Description |
|---|---|---|
| `adb_logcat` | Read-only | Snapshot logcat filtered by app PID, priority level, and tag filterspecs. |
| `adb_logcat_wait` | Read-only | Poll logcat until a regex pattern matches (8 s per call, up to 120 s total). |
| `adb_logcat_follow` | Read-only | Start, read (up to 500 lines), or stop a bounded continuous logcat capture. |
| `adb_clear_logcat` | Destructive (`force_ask`) | Clear device logcat buffers. |

### UI Inspection & Capture

| Tool | Mode | Description |
|---|---|---|
| `adb_get_ui_tree` | Read-only | Dump a compact foreground UI hierarchy with bounds and centers (supports regex `filter`). |
| `adb_capture_screen` | Read-only | Capture the foreground screen to a local temp PNG (returns `{ path, bytes }`, never inline base64). |
| `adb_wait_for` | Read-only | Wait for a UI node (`text`, `desc`, `id`) to appear or disappear (`gone: true`). |

### UI Interaction

| Tool | Mode | Description |
|---|---|---|
| `adb_tap_element` | Mutating | Find a foreground UI node by `text`, `desc`, or `id` and tap its center. |
| `adb_tap` | Mutating | Tap screen pixel coordinates `(x, y)` with foreground package enforcement. |
| `adb_swipe` | Mutating | Swipe by direction (`up`/`down`/`left`/`right`) + screen fraction, or explicit `(x1,y1)-(x2,y2)`. |
| `adb_input_text` | Mutating | Type ASCII (or `transliterate: true`) text into the focused field of the target app. |
| `adb_key` | Mutating | Send key events (`BACK`, `HOME`, `ENTER`, `ESCAPE`, `APP_SWITCH`, etc.). |

### App Lifecycle & Deployment

| Tool | Mode | Description |
|---|---|---|
| `adb_install_apk` | Mutating | Install/update an APK strictly contained within the canonical workspace root (`allowTestOnly` supported). |
| `adb_deploy` | Mutating | Install debug APK, clear logcat, launch app, and optionally start `adb_logcat_follow`. |
| `adb_launch_app` | Mutating | Launch the resolved launcher activity of the target package. |
| `adb_stop_app` | Destructive | Force-stop the target package (`am force-stop`). |

### Private App Files (`run-as`)

| Tool | Mode | Description |
|---|---|---|
| `adb_list_app_files` | Read-only | List a private directory (`files/`, `databases/`, etc.) via `run-as`. |
| `adb_read_app_file` | Read-only (`ask` gated) | Read a private text file under `files/`, `cache/`, `databases/`, `shared_prefs/`, `no_backup/`, or `code_cache/`. |
| `adb_pull_app_file` | Read-only (`ask` gated) | Pull a private binary or SQLite file (including `-wal`/`-shm` sidecars) to a temp dir. |

### Device State, Demo Mode & Recording

| Tool | Mode | Description |
|---|---|---|
| `adb_set_screen` | Mutating | Toggle `stayAwake` or lock orientation (`auto`, `portrait`, `landscape`); auto-restores on exit. |
| `adb_set_connectivity` | Mutating | Toggle Wi-Fi and mobile data for offline testing; auto-restores on exit. |
| `adb_demo_mode` | Mutating | Enter or exit clean SystemUI demo mode (`9:41`, full battery/signal); auto-restores on exit. |
| `adb_screenrecord` | Mutating | Blocking MP4 screen recording on-device (up to 180 s), pulled locally and deleted from device. |
| `adb_screenrecord_start` | Mutating | Start a background on-device `screenrecord` session and return a handle. |
| `adb_screenrecord_stop` | Mutating | Stop an active `screenrecord` session, pull the MP4 locally, and clean up the device. |
| `adb_scrcpy_record` | Mutating | Blocking MP4 screen recording via host `scrcpy` (up to 600 s). |
| `adb_scrcpy_record_start` | Mutating | Start a background `scrcpy` recording and return a handle. |
| `adb_scrcpy_record_stop` | Mutating | Stop an active `scrcpy` recording (`SIGINT`), validate the MP4, and return its local path. |

> Seven additional app-only tools (`app_get_state`, `app_select_target`, `app_get_ui_tree`, `app_device_action`, `app_screen_frame`, `app_logcat_poll`, `app_save_annotated_screenshot`) carry `_meta.ui.visibility: ["app"]` for internal MCP App panel communication and are hidden from the model.

---

## Security Model & Safety Guardrails

1. **Loopback WebSocket + Per-Process Token:** `ws-server.ts` binds `127.0.0.1:0` before MCP stdio starts, advertising the exact `ws://127.0.0.1:<port>` origin in `_meta.ui.csp.connectDomains`. Connections require a valid loopback `Host` header and constant-time (`crypto.timingSafeEqual`) verification of a 256-bit random token that is injected only into the `ui://` resource HTML and never exposed in tool outputs.
2. **PreToolUse Bash & Mutation Guard (`hooks.json`):**
   - `run_command` calls (and `.sh` scripts they invoke) are parsed and classified: destructive commands (`fastboot`, `adb reboot`, `pm clear`, `adb uninstall`, `gradlew connectedCheck`, interactive `adb logcat` without `-d`) are denied; mutating `adb` commands require confirmation (`ask`); read-only `adb devices` / diagnostics pass.
   - Mutating `adb_*` MCP calls (`call_mcp_tool`, `mcp_tool`, or direct/prefixed names) are gated with `ask`, or `force_ask` (uncached) for `adb_clear_logcat` and `allowSystemUi: true`.
3. **Encoder & Subprocess Hygiene:** Live screen and logcat streams are reference-counted per subscriber and killed immediately when clients disconnect. Starting a recording automatically pauses active screen streaming to prevent hardware H.264 encoder contention and resumes on stop. Server shutdown (`SIGINT`, `SIGTERM`, stdin EOF) tears down all streams, recordings, `adb forward` tunnels, temp capture directories, and modified device/demo states.

---

## Development & Testing

```bash
# Install dependencies
bun install

# Type-check strict TypeScript
bun run typecheck

# Build dist/app.html, dist/server.js, and dist/pre-tool-use.js
bun run build

# Run full unit, integration, and bundle test suite
bun test
```

---

## License

[MIT](LICENSE)
