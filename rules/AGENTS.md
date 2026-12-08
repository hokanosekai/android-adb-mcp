# Android ADB (`android-adb`) Guardrails

- Prefer `android-adb` MCP tools (`adb_list_devices`, `adb_logcat`, `adb_get_ui_tree`, `adb_deploy`, `adb_tap_element`, etc.) over raw `adb` or `fastboot` commands in `run_command`.
- Use `adb_open_panel` when visual screen inspection, direct tap/swipe interaction, or live logcat streaming would help debug the app.
- Always pass an explicit `serial` when multiple devices or emulators are connected; never attempt to bypass foreground focus checks, canonical workspace APK containment, `run-as` app-path restrictions, or `PreToolUse` safety hooks.
- Never print, log, echo, or expose WebSocket tokens or secrets redacted from device output.
