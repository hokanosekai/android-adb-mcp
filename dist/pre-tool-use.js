// @bun
// src/hooks/pre-tool-use.ts
import { readFile } from "fs/promises";

// src/core/bash-guard.ts
function tokenize(command) {
  const words = [];
  let word = "";
  let active = false;
  let quote = null;
  let escaped = false;
  let hasSeparator = false;
  let ambiguous = false;
  let hasGlob = false;
  const globIndexes = [];
  let wordHasGlob = false;
  for (let i = 0;i < command.length; i += 1) {
    const char = command[i];
    const next = command[i + 1] ?? "";
    if (escaped) {
      word += char;
      active = true;
      escaped = false;
      continue;
    }
    if (quote === "'") {
      if (char === "'")
        quote = null;
      else
        word += char;
      active = true;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      active = true;
      continue;
    }
    if (quote === '"') {
      if (char === '"')
        quote = null;
      else {
        if (char === "$" || char === "`")
          ambiguous = true;
        word += char;
      }
      active = true;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      active = true;
      continue;
    }
    if (char === "$" || char === "`") {
      ambiguous = true;
      if (char === "$" && next === "(")
        hasSeparator = true;
      word += char;
      active = true;
      continue;
    }
    if ("*?[]{}".includes(char)) {
      hasGlob = true;
      wordHasGlob = true;
    }
    if (char === ";" || char === "|" || char === `
` || char === "\r") {
      hasSeparator = true;
      if (active) {
        words.push(word);
        if (wordHasGlob)
          globIndexes.push(words.length - 1);
      }
      words.push(char === "|" && next === "|" ? "||" : char);
      if (char === "|" && next === "|")
        i += 1;
      word = "";
      active = false;
      wordHasGlob = false;
      continue;
    }
    if (char === "&" && next === "&") {
      hasSeparator = true;
      if (active) {
        words.push(word);
        if (wordHasGlob)
          globIndexes.push(words.length - 1);
      }
      words.push("&&");
      word = "";
      active = false;
      wordHasGlob = false;
      i += 1;
      continue;
    }
    if (char === ">" || char === "<" || char === "&" || char === "{" || char === "}") {
      ambiguous = true;
      active = true;
      word += char;
      continue;
    }
    if (/\s/.test(char)) {
      if (active) {
        words.push(word);
        if (wordHasGlob)
          globIndexes.push(words.length - 1);
      }
      word = "";
      active = false;
      wordHasGlob = false;
      continue;
    }
    word += char;
    active = true;
  }
  if (escaped || quote)
    ambiguous = true;
  if (active) {
    words.push(word);
    if (wordHasGlob)
      globIndexes.push(words.length - 1);
  }
  return { words, hasSeparator, ambiguous, hasGlob, globIndexes };
}
function basename(token) {
  return token.split("/").at(-1) ?? token;
}
function commandIndex(words) {
  let index = 0;
  while (index < words.length) {
    const wrapper = basename(words[index]);
    if (wrapper === "timeout") {
      index += 1;
      while (index < words.length && words[index].startsWith("-")) {
        const option = words[index];
        if (["--foreground", "--preserve-status", "--verbose"].includes(option) || /^--(?:signal|kill-after)=/.test(option)) {
          index += 1;
          continue;
        }
        if (["-s", "--signal", "-k", "--kill-after"].includes(option)) {
          index += 2;
          continue;
        }
        break;
      }
      index += 1;
      continue;
    }
    if (wrapper === "env") {
      if (["-S", "--split-string"].includes(words[index + 1]) || /^-S.+$/s.test(words[index + 1] ?? "") || /^--split-string=/.test(words[index + 1] ?? ""))
        return index;
      index += 1;
      while (index < words.length) {
        if (/^[A-Za-z_][A-Za-z0-9_]*=[^$`]*$/.test(words[index])) {
          index += 1;
          continue;
        }
        if (["-i", "--ignore-environment", "-0", "--null"].includes(words[index])) {
          index += 1;
          continue;
        }
        if (words[index] === "--") {
          index += 1;
          break;
        }
        if (["-u", "--unset", "-C", "--chdir", "-S", "--split-string"].includes(words[index])) {
          index += 2;
          continue;
        }
        if (["--unset", "--chdir", "--split-string", "--argv0"].includes(words[index])) {
          index += 2;
          continue;
        }
        if (/^--(?:unset|chdir|split-string|argv0)=/.test(words[index])) {
          index += 1;
          continue;
        }
        break;
      }
      continue;
    }
    if (wrapper === "nice") {
      index += 1;
      if (["-n", "--adjustment"].includes(words[index]))
        index += 2;
      else if (/^--adjustment=/.test(words[index] ?? ""))
        index += 1;
      else if (/^-\d+$/.test(words[index] ?? ""))
        index += 1;
      continue;
    }
    if (wrapper === "time") {
      index += 1;
      while (["-p", "--portability", "-v"].includes(words[index]) || ["-f", "--format", "-o", "--output"].includes(words[index])) {
        index += ["-f", "--format", "-o", "--output"].includes(words[index]) ? 2 : 1;
      }
      continue;
    }
    if (wrapper === "command") {
      index += 1;
      if (words[index] === "-p")
        index += 1;
      continue;
    }
    if (wrapper === "nohup") {
      index += 1;
      continue;
    }
    if (wrapper === "sudo") {
      index += 1;
      while (index < words.length) {
        const option = words[index];
        if (["-E", "-H", "-n", "-S", "-k", "-K", "-b", "-s", "-i", "-P", "--login", "--non-interactive", "--set-home", "--preserve-env"].includes(option) || /^--preserve-env=/.test(option)) {
          index += 1;
          continue;
        }
        if (["-u", "--user", "-g", "--group", "-h", "--host", "-p", "--prompt", "-C", "--close-from", "-D", "--chdir", "--role", "--type", "--command-timeout"].includes(option)) {
          index += 2;
          continue;
        }
        if (/^-(?:u|g|h|p|C|D).+/.test(option) || /^--(?:user|group|host|prompt|chdir|role|type|command-timeout)=/.test(option)) {
          index += 1;
          continue;
        }
        break;
      }
      continue;
    }
    if (wrapper === "doas") {
      index += 1;
      if (words[index] === "--") {
        index += 1;
        continue;
      }
      while (["-u", "-C"].includes(words[index]))
        index += 2;
      while (["-n", "-s"].includes(words[index]))
        index += 1;
      if (words[index] === "--")
        index += 1;
      continue;
    }
    if (wrapper === "pkexec") {
      index += 1;
      continue;
    }
    return index;
  }
  return index;
}
function fail(binary, reason, serial) {
  return { kind: "deny", binary, reason, ...serial ? { serial } : {} };
}
function isLogcatFilterspec(value) {
  return /^(?:[\w.$]+|\*):[VDIWEFS]$/.test(value);
}
function hasOnlyLogcatFilterspecGlobs(parsed, executableIndex) {
  if (parsed.globIndexes.length === 0 || parsed.globIndexes.some((index) => index <= executableIndex))
    return false;
  let index = executableIndex + 1;
  while (index < parsed.words.length) {
    const flag = parsed.words[index];
    if (["-s", "-t", "-H", "-P", "-L"].includes(flag)) {
      index += 2;
      continue;
    }
    if (["-d", "-e"].includes(flag)) {
      index += 1;
      continue;
    }
    break;
  }
  if (parsed.words[index]?.toLowerCase() !== "logcat")
    return false;
  const args = parsed.words.slice(index + 1);
  if (!args.includes("-d"))
    return false;
  return parsed.globIndexes.every((globIndex) => globIndex > index + 1 && isLogcatFilterspec(parsed.words[globIndex]));
}
function parseAdbInvocation(words, executableIndex) {
  const binary = basename(words[executableIndex]);
  if (binary === "fastboot")
    return fail("fastboot", "All fastboot commands are denied.");
  if (/[$*?\[\]{}]/.test(words[executableIndex]))
    return fail("adb", "Ambiguous adb executable path.");
  let index = executableIndex + 1;
  let serial;
  while (index < words.length) {
    const flag = words[index];
    if (flag === "-s" || flag === "-t" || flag === "-H" || flag === "-P" || flag === "-L") {
      if (!words[index + 1] || words[index + 1].startsWith("-"))
        return fail("adb", `Missing argument for ${flag}.`, serial);
      if (flag === "-s")
        serial = words[index + 1];
      index += 2;
      continue;
    }
    if (flag === "-d" || flag === "-e") {
      index += 1;
      continue;
    }
    if (flag.startsWith("-"))
      return fail("adb", `Unknown global adb option: ${flag}.`, serial);
    break;
  }
  const subcommand = words[index];
  if (!subcommand)
    return fail("adb", "Missing adb subcommand.", serial);
  const args = words.slice(index + 1);
  const lower = subcommand.toLowerCase();
  if (lower === "reboot" || lower.startsWith("reboot-") || lower === "root" || lower === "disable-verity" || lower === "remount" || lower === "uninstall") {
    return fail("adb", `adb ${subcommand} command is forbidden.`, serial);
  }
  if (lower === "wait-for-device")
    return fail("adb", "adb wait-for-device is denied because it can hang indefinitely: use adb_wait_device (bounded).", serial);
  if (lower === "logcat") {
    if (args.includes("-c") || args.includes("--clear")) {
      if (args.some((arg) => !["-c", "--clear", "-b"].includes(arg) && !/^[\w.-]+$/.test(arg)))
        return fail("adb", "Ambiguous options with logcat -c.", serial);
      return { kind: "confirm", binary: "adb", forceStop: false, requiresSerial: true, reason: "clear the logcat buffer", ...serial ? { serial } : {} };
    }
    if (!args.includes("-d"))
      return fail("adb", "add -d, or use adb_logcat / adb_logcat_follow.", serial);
    if (args.some((arg) => ["-G", "--set-buffer-size", "-f", "--file"].includes(arg))) {
      return fail("adb", "This logcat option modifies buffers or writes a file and is forbidden.", serial);
    }
    for (let optionIndex = 0;optionIndex < args.length; optionIndex += 1) {
      const option = args[optionIndex];
      if (option === "-d")
        continue;
      if (["-t", "-T", "-b", "-v", "-e", "-m"].includes(option)) {
        if (!args[optionIndex + 1] || args[optionIndex + 1].startsWith("-"))
          return fail("adb", `Missing logcat argument for ${option}.`, serial);
        optionIndex += 1;
        continue;
      }
      if (option === "-s")
        continue;
      if (option.startsWith("--pid="))
        continue;
      if (option === "--pid") {
        if (!args[optionIndex + 1])
          return fail("adb", "Missing logcat argument for --pid.", serial);
        optionIndex += 1;
        continue;
      }
      if (option.startsWith("-"))
        return fail("adb", `Unclassified logcat option: ${option}.`, serial);
      if (!isLogcatFilterspec(option))
        return fail("adb", `Unclassified logcat argument: ${option}.`, serial);
    }
    return { kind: "allow", binary: "adb", ...serial ? { serial } : {} };
  }
  if (lower === "devices")
    return { kind: "allow", binary: "adb", ...serial ? { serial } : {} };
  if (lower === "shell") {
    let shellIndex = 0;
    while (["-t", "-n", "-T"].includes(args[shellIndex]))
      shellIndex += 1;
    const remoteCommand = tokenize(args.slice(shellIndex).join(" "));
    if (remoteCommand.ambiguous || remoteCommand.hasSeparator)
      return fail("adb", "Ambiguous adb shell command, denied for safety.", serial);
    const shellCommand = remoteCommand.words[0];
    const shellArgs = remoteCommand.words.slice(1);
    if (!shellCommand)
      return fail("adb", "Interactive adb shell without a command is denied.", serial);
    if (shellCommand.startsWith("-"))
      return fail("adb", `Unknown adb shell option: ${shellCommand}.`, serial);
    const shellName = basename(shellCommand).toLowerCase();
    if (shellName === "input") {
      return fail("adb", "adb shell input is forbidden: use adb_tap_element, adb_tap, adb_key, adb_swipe, or adb_input_text (session confirmation supported).", serial);
    }
    if (shellName === "su" || shellName === "rm" || shellName.startsWith("reboot")) {
      return fail("adb", `adb shell ${shellCommand} is forbidden.`, serial);
    }
    if (shellName === "svc" || shellName === "wm" || shellName === "cmd" && (shellArgs[0] ?? "").toLowerCase() === "window") {
      const tool = shellName === "svc" && ["wifi", "data", "nfc", "bluetooth"].includes((shellArgs[0] ?? "").toLowerCase()) ? "adb_set_connectivity" : "adb_set_screen";
      return fail("adb", `adb shell ${shellCommand}${shellArgs[0] ? ` ${shellArgs[0]}` : ""} is forbidden: use ${tool}, which restores initial state at session end.`, serial);
    }
    if (shellName === "screenrecord") {
      return fail("adb", "adb shell screenrecord is forbidden: use adb_screenrecord (blocking) or adb_screenrecord_start / adb_screenrecord_stop, which check foreground focus, pull the MP4, and clean up the device (if screenrecord binary is missing on device, use adb_scrcpy_record).", serial);
    }
    if (shellName === "am" && (shellArgs[0] ?? "").toLowerCase() === "broadcast" && shellArgs.some((arg) => arg.toLowerCase().startsWith("com.android.systemui.demo"))) {
      return fail("adb", "com.android.systemui.demo broadcasts are forbidden: use adb_demo_mode (enter / exit), which restores sysui_demo_allowed.", serial);
    }
    if (shellName === "pm" && ["clear", "uninstall"].includes((shellArgs[0] ?? "").toLowerCase())) {
      return fail("adb", `adb shell pm ${shellArgs[0]} is forbidden.`, serial);
    }
    if (shellName === "settings" && ["put", "delete", "reset"].includes((shellArgs[0] ?? "").toLowerCase())) {
      const demo = shellArgs.some((arg) => arg.toLowerCase() === "sysui_demo_allowed");
      return fail("adb", `adb shell settings ${shellArgs[0]} is forbidden: ${demo ? "use adb_demo_mode (demo status bar), which restores sysui_demo_allowed" : "use adb_set_screen (rotation, stay awake), which restores initial state"} at session end.`, serial);
    }
    if (shellName === "settings" && (shellArgs[0] ?? "").toLowerCase() === "get")
      return { kind: "allow", binary: "adb", ...serial ? { serial } : {} };
    if (shellName === "top" && !shellArgs.includes("-n"))
      return fail("adb", "adb shell top without -n is denied because it can block indefinitely.", serial);
    if (shellName === "dumpsys") {
      const mutatingDumpsysCommands = new Set([
        "--reset",
        "--clear",
        "set",
        "reset",
        "unplug",
        "force-idle",
        "unforce",
        "step",
        "whitelist",
        "tempwhitelist",
        "enable",
        "disable",
        "kill",
        "hang",
        "send-trim-memory",
        "dumpheap",
        "force-suspend",
        "set-mode",
        "set-adaptive-power-saver-enabled",
        "set-fixed-performance-mode-enabled",
        "set-user-inactive",
        "set-low-power-standby-active"
      ]);
      if (shellArgs.some((arg) => mutatingDumpsysCommands.has(arg.toLowerCase()))) {
        return fail("adb", "This dumpsys subcommand modifies device state and is forbidden.", serial);
      }
      if (shellArgs[0] === "deviceidle" && shellArgs.length > 1)
        return fail("adb", "dumpsys deviceidle actions are forbidden.", serial);
      return { kind: "allow", binary: "adb", ...serial ? { serial } : {} };
    }
    if (shellName === "getprop" || shellName === "pidof")
      return { kind: "allow", binary: "adb", ...serial ? { serial } : {} };
    if (shellName === "cmd" && (shellArgs[0] ?? "").toLowerCase() === "package" && (shellArgs[1] ?? "").toLowerCase() === "resolve-activity") {
      return { kind: "allow", binary: "adb", ...serial ? { serial } : {} };
    }
    const forceStop = shellName === "am" && (shellArgs[0] ?? "").toLowerCase() === "force-stop";
    return { kind: "confirm", binary: "adb", forceStop, requiresSerial: true, reason: forceStop ? "force-stop the application" : `run adb shell ${shellCommand}`, ...serial ? { serial } : {} };
  }
  if (lower === "exec-out" && args[0] === "screencap") {
    if (args.length > 2 || args.length === 2 && args[1] !== "-p")
      return fail("adb", "Only standard screencap captures are allowed: adb_capture_screen writes the PNG and its downscaled image for you.", serial);
    return { kind: "allow", binary: "adb", ...serial ? { serial } : {} };
  }
  if (lower === "exec-out" && args[0] === "uiautomator" && args[1] === "dump") {
    if (args[2] === "/dev/tty" && args.length === 3)
      return { kind: "allow", binary: "adb", ...serial ? { serial } : {} };
    return fail("adb", "Only uiautomator capture to /dev/tty is allowed: adb_get_ui_tree (filter) and adb_tap_element read the tree for you.", serial);
  }
  if (lower === "exec-out" && args[0] === "run-as") {
    return { kind: "confirm", binary: "adb", forceStop: false, requiresSerial: true, reason: "run adb exec-out run-as (adb_pull_app_file copies private files, including SQLite database and -wal)", ...serial ? { serial } : {} };
  }
  if (lower === "install" || lower === "pull" || lower === "push" || lower === "forward" || lower === "reverse") {
    return { kind: "confirm", binary: "adb", forceStop: false, requiresSerial: true, reason: `run adb ${subcommand}`, ...serial ? { serial } : {} };
  }
  if (["connect", "disconnect", "pair", "tcpip", "usb", "kill-server", "start-server"].includes(lower)) {
    const requiresSerial = lower === "tcpip" || lower === "usb";
    const target = lower === "disconnect" ? args[0] ?? "all connected devices (no serial specified)" : lower === "connect" || lower === "pair" ? args[0] : undefined;
    return { kind: "confirm", binary: "adb", forceStop: false, requiresSerial, ...target ? { target } : {}, reason: `run adb ${subcommand}`, ...serial ? { serial } : {} };
  }
  return fail("adb", `Unclassified adb command: ${subcommand}.`, serial);
}
function classifyParsedBashCommand(command, parsed) {
  let assignmentIndex = 0;
  while (/^[A-Za-z_][A-Za-z0-9_]*=[^$`]*$/.test(parsed.words[assignmentIndex] ?? ""))
    assignmentIndex += 1;
  const commandWords = parsed.words.slice(assignmentIndex);
  const candidateIndex = assignmentIndex + commandIndex(commandWords);
  for (let index = 0;index < parsed.words.length; index += 1) {
    if (index !== candidateIndex || basename(parsed.words[index]) !== "env")
      continue;
    const option = parsed.words[index + 1] ?? "";
    const splitPayload = option === "-S" || option === "--split-string" ? parsed.words[index + 2] ?? "" : /^-S(.+)$/s.exec(option)?.[1] ?? /^--split-string=(.*)$/s.exec(option)?.[1] ?? "";
    if (splitPayload) {
      const splitCommand = tokenize(splitPayload);
      let splitAssignmentIndex = 0;
      while (/^[A-Za-z_][A-Za-z0-9_]*=[^$`]*$/.test(splitCommand.words[splitAssignmentIndex] ?? ""))
        splitAssignmentIndex += 1;
      const splitExecutable = splitCommand.words[splitAssignmentIndex + commandIndex(splitCommand.words.slice(splitAssignmentIndex))];
      const reconstructedBinary = basename(splitExecutable ?? "");
      if (reconstructedBinary === "adb" || reconstructedBinary === "fastboot" || (splitCommand.hasSeparator || splitCommand.ambiguous) && /\b(?:adb|fastboot)\b/.test(splitPayload)) {
        return fail(reconstructedBinary === "fastboot" || /\bfastboot\b/.test(splitPayload) ? "fastboot" : "adb", "env split-string reconstructs an unanalyzed command; denied for safety.");
      }
    }
  }
  const firstWord = parsed.words[0];
  const executableToken = parsed.words[candidateIndex];
  const executableHasGlob = parsed.globIndexes.includes(candidateIndex);
  if (executableHasGlob)
    return fail("adb", "Ambiguous glob on executable program, command denied.");
  if (parsed.hasGlob && firstWord && /[*?\[\]{}]/.test(firstWord)) {
    return fail("adb", "Ambiguous glob on executable program or wrapper; command denied.");
  }
  const executable = executableToken;
  if (parsed.hasGlob && executable && /[*?\[\]{}]/.test(executable)) {
    return fail(/fastboot/.test(executable) ? "fastboot" : "adb", "Ambiguous glob or pattern on executable program.");
  }
  const executableWord = parsed.words[candidateIndex];
  if (executableWord && basename(executableWord) === "scrcpy" && !(parsed.words.length > candidateIndex + 1 && parsed.words.slice(candidateIndex + 1).every((word) => ["--version", "-v", "--help", "-h"].includes(word)))) {
    return fail("adb", "scrcpy is forbidden in Bash: use adb_scrcpy_record (blocking) or adb_scrcpy_record_start / adb_scrcpy_record_stop, which check foreground focus, ask for confirmation, and clean up the file and process.");
  }
  const executableIndexes = parsed.words.flatMap((word, index) => ["adb", "fastboot"].includes(basename(word)) ? [index] : []);
  if (parsed.hasGlob && executableIndexes.length > 0 && !hasOnlyLogcatFilterspecGlobs(parsed, executableIndexes[0])) {
    const binary = basename(parsed.words[executableIndexes[0]]) === "fastboot" ? "fastboot" : "adb";
    return fail(binary, "Ambiguous glob in an adb/fastboot command.");
  }
  const gradleIndex = parsed.words.findIndex((word) => ["gradlew", "gradle"].includes(basename(word)));
  if (gradleIndex >= 0 && parsed.words.slice(gradleIndex + 1).some((word) => /connected(?:Check|\w*AndroidTest)\b/i.test(word))) {
    return fail("adb", "gradlew connectedCheck / connectedAndroidTest is forbidden: AGP uninstalls the app and wipes its private data. Run instrumented tests with am instrument, or use adb_deploy to install.");
  }
  if (executableIndexes.length === 0) {
    const standaloneFastboot = /(?:^|[\s;|&(`'"/])fastboot(?=$|[\s;|&)`'"])/;
    const standaloneAdbOrFastboot = /(?:^|[\s;|&(`'"/])(?:adb|fastboot)(?=$|[\s;|&)`'"])/;
    if ((parsed.hasSeparator || parsed.ambiguous) && standaloneAdbOrFastboot.test(command)) {
      return fail(standaloneFastboot.test(command) ? "fastboot" : "adb", "Compound or ambiguous Bash command containing adb/fastboot.");
    }
    return { kind: "unrelated" };
  }
  const binary = basename(parsed.words[executableIndexes[0]]) === "fastboot" ? "fastboot" : "adb";
  if (parsed.ambiguous)
    return fail(binary, "Ambiguous Bash command, denied for safety.");
  if (parsed.hasSeparator)
    return fail(binary, "Compound Bash commands containing adb/fastboot are denied.");
  const executableIndex = executableIndexes[0];
  const words = parsed.words;
  let index = 0;
  while (index < executableIndex) {
    const wrapper = basename(words[index]);
    if (wrapper === "timeout") {
      if (!/^\d+(?:\.\d+)?(?:s|m|h)?$/.test(words[index + 1] ?? ""))
        return fail(binary, "Ambiguous timeout prefix.");
      index += 2;
      continue;
    }
    if (wrapper === "env") {
      let assignments = 0;
      index += 1;
      while (index < executableIndex && /^[A-Za-z_][A-Za-z0-9_]*=[^$`]*$/.test(words[index])) {
        assignments += 1;
        index += 1;
      }
      if (assignments === 0)
        return fail(binary, "Ambiguous env prefix.");
      continue;
    }
    if (wrapper === "nice") {
      index += 1;
      if (["-n", "--adjustment"].includes(words[index]))
        index += 2;
      else if (/^--adjustment=/.test(words[index] ?? ""))
        index += 1;
      else if (/^-\d+$/.test(words[index] ?? ""))
        index += 1;
      continue;
    }
    if (wrapper === "time") {
      index += 1;
      while (["-p", "--portability", "-v"].includes(words[index]) || ["-f", "--format", "-o", "--output"].includes(words[index])) {
        index += ["-f", "--format", "-o", "--output"].includes(words[index]) ? 2 : 1;
      }
      continue;
    }
    if (wrapper === "command") {
      index += 1;
      if (words[index] === "-p")
        index += 1;
      continue;
    }
    if (wrapper === "nohup") {
      index += 1;
      continue;
    }
    return fail(binary, `Unknown prefix before ${binary}.`);
  }
  if (index !== executableIndex)
    return fail(binary, `Ambiguous prefix before ${binary}.`);
  if (executableIndexes.length !== 1)
    return fail(binary, "Multiple adb/fastboot invocations in a single command.");
  return parseAdbInvocation(words, executableIndex);
}
function splitTopLevelCommands(parsed) {
  const segments = [];
  let words = [];
  let globIndexes = [];
  let precededByPipe = false;
  for (let index = 0;index < parsed.words.length; index += 1) {
    const word = parsed.words[index];
    if ([";", "&&", "||", "|", `
`, "\r"].includes(word)) {
      if (words.length)
        segments.push({ parsed: { words, globIndexes, hasGlob: globIndexes.length > 0, hasSeparator: false, ambiguous: false }, precededByPipe });
      precededByPipe = word === "|";
      words = [];
      globIndexes = [];
      continue;
    }
    if (parsed.globIndexes.includes(index))
      globIndexes.push(words.length);
    words.push(word);
  }
  if (words.length)
    segments.push({ parsed: { words, globIndexes, hasGlob: globIndexes.length > 0, hasSeparator: false, ambiguous: false }, precededByPipe });
  return segments;
}
function isAdbShell(words) {
  const adbIndex = words.findIndex((word) => basename(word) === "adb");
  if (adbIndex < 0)
    return false;
  let index = adbIndex + 1;
  while (index < words.length) {
    const option = words[index];
    if (["-s", "-t", "-H", "-P", "-L"].includes(option)) {
      index += 2;
      continue;
    }
    if (["-d", "-e"].includes(option)) {
      index += 1;
      continue;
    }
    break;
  }
  return words[index]?.toLowerCase() === "shell";
}
function stripHeredocs(command) {
  const lines = command.split(`
`);
  const kept = [];
  let terminator = null;
  for (const line of lines) {
    if (terminator !== null) {
      if (line.replace(/^\t+/, "") === terminator)
        terminator = null;
      continue;
    }
    const match = line.match(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1/);
    if (match) {
      terminator = match[2];
      kept.push(line.slice(0, match.index));
      continue;
    }
    kept.push(line);
  }
  return kept.join(`
`);
}
function classifyBashCommand(rawCommand) {
  const command = stripHeredocs(rawCommand);
  const parsed = tokenize(command);
  if (!parsed.hasSeparator || parsed.ambiguous)
    return classifyParsedBashCommand(command, parsed);
  const segments = splitTopLevelCommands(parsed);
  for (const segment of segments) {
    if (segment.precededByPipe && isAdbShell(segment.parsed.words))
      return fail("adb", "Piped input to adb shell is denied.");
  }
  const decisions = segments.map(({ parsed: segment }) => classifyParsedBashCommand(segment.words.join(" "), segment));
  const denied = decisions.find((decision) => decision.kind === "deny");
  if (denied?.kind === "deny")
    return denied;
  const relevant = decisions.filter((decision) => decision.kind !== "unrelated");
  const confirmations = relevant.filter((decision) => decision.kind === "confirm");
  const serials = new Set(relevant.flatMap((decision) => decision.kind === "allow" || decision.kind === "confirm" ? decision.serial ? [decision.serial] : [] : []));
  if (serials.size > 1)
    return fail("adb", "Compound command targets multiple serials; execution denied.");
  if (confirmations.length) {
    const first = confirmations[0];
    if (first.kind !== "confirm")
      return { kind: "unrelated" };
    return {
      ...first,
      reason: confirmations.map((decision) => decision.kind === "confirm" ? decision.reason : "").filter(Boolean).join(" then "),
      forceStop: confirmations.every((decision) => decision.kind === "confirm" && decision.forceStop),
      requiresSerial: confirmations.some((decision) => decision.kind === "confirm" && decision.requiresSerial),
      ...serials.size === 1 ? { serial: [...serials][0] } : {}
    };
  }
  if (relevant.some((decision) => decision.kind === "allow"))
    return { kind: "allow", binary: "adb", ...serials.size === 1 ? { serial: [...serials][0] } : {} };
  return { kind: "unrelated" };
}
function scriptPathOf(command) {
  const parsed = tokenize(command);
  if (parsed.ambiguous)
    return null;
  let index = 0;
  while (/^[A-Za-z_][A-Za-z0-9_]*=[^$`]*$/.test(parsed.words[index] ?? ""))
    index += 1;
  let candidate = parsed.words[index] ?? "";
  if (["sh", "bash", "zsh", "dash", "source", "."].includes(basename(candidate)))
    candidate = parsed.words[index + 1] ?? "";
  if (!candidate || /[$`*?\[\]{}]/.test(candidate))
    return null;
  if (!(candidate.startsWith("/") || candidate.startsWith("./") || candidate.startsWith("../") || /\.sh$/.test(candidate)))
    return null;
  return candidate;
}
function classifyScriptSource(path, source) {
  const reasons = [];
  const lines = source.split(/\r?\n/);
  for (let number = 0;number < lines.length; number += 1) {
    const raw = lines[number].replace(/^\s+/, "");
    if (!raw || raw.startsWith("#") || !/\b(?:adb|fastboot|gradlew?|scrcpy)\b/.test(raw))
      continue;
    const line = raw.replace(/\$\{[^}]*\}|\$[A-Za-z_][A-Za-z0-9_]*|\$[0-9@#*]/g, "X");
    const decision = classifyBashCommand(line);
    if (decision.kind === "deny") {
      if (/ambiguous|compound|unclassified/i.test(decision.reason)) {
        reasons.push(`line ${number + 1} unanalyzable (${line.slice(0, 60)})`);
        continue;
      }
      return fail(decision.binary, `script ${path}, line ${number + 1}: ${decision.reason}`);
    }
    if (decision.kind === "confirm")
      reasons.push(`line ${number + 1}: ${decision.reason}`);
  }
  if (reasons.length)
    return { kind: "confirm", binary: "adb", forceStop: false, requiresSerial: false, reason: `run script ${path} (${reasons.slice(0, 4).join("; ")}${reasons.length > 4 ? "; ..." : ""})` };
  return { kind: "unrelated" };
}
async function classifyScriptInvocation($, command) {
  const candidate = scriptPathOf(command);
  if (!candidate)
    return { kind: "unrelated" };
  let path = candidate;
  if (!path.startsWith("/")) {
    try {
      path = `${String(await $.session.cwd()).replace(/\/$/, "")}/${candidate.replace(/^\.\//, "")}`;
    } catch {
      return { kind: "unrelated" };
    }
  }
  let source = "";
  try {
    source = await $.fs.read(path);
  } catch {
    return { kind: "unrelated" };
  }
  if (typeof source !== "string" || source.length > 256 * 1024)
    return { kind: "unrelated" };
  return classifyScriptSource(candidate, source);
}

// src/hooks/pre-tool-use.ts
var ALLOW = { decision: "allow" };
var MUTATING_ADB_TOOL_PATTERN = /adb_(tap|tap_element|swipe|key|input_text|install_apk|deploy|launch_app|stop_app|clear_logcat|read_app_file|pull_app_file|set_screen|set_connectivity|demo_mode|screenrecord|scrcpy_record)(?:_start|_stop)?$/i;
function asRecord(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      return {};
    }
  }
  return {};
}
function firstNonEmptyString(...values) {
  for (const val of values) {
    if (typeof val === "string" && val.trim().length > 0) {
      return val;
    }
  }
  return "";
}
function extractToolName(payload) {
  const toolCall = asRecord(payload.toolCall);
  return firstNonEmptyString(toolCall.name, toolCall.toolName, payload.tool_name, payload.toolName, payload.name).trim();
}
function extractToolArgs(payload) {
  const toolCall = asRecord(payload.toolCall);
  const candidate = toolCall.args ?? toolCall.arguments ?? payload.tool_input ?? payload.toolInput ?? payload.args ?? payload.arguments;
  return asRecord(candidate);
}
function extractCwd(payload, args, deps) {
  const toolCall = asRecord(payload.toolCall);
  const found = firstNonEmptyString(args.Cwd, args.cwd, payload.cwd, payload.workspace, payload.workspaceRoot, toolCall.cwd).trim();
  if (found)
    return found;
  return deps?.cwd?.() ?? process.cwd();
}
function evaluateMcpTool(rawToolName, toolArgs, serverName = "") {
  if (serverName && !/adb/i.test(serverName)) {
    return ALLOW;
  }
  const match = rawToolName.match(MUTATING_ADB_TOOL_PATTERN);
  if (!match) {
    return ALLOW;
  }
  const canonicalTool = match[0].toLowerCase();
  const serial = typeof toolArgs.serial === "string" && toolArgs.serial.trim() ? ` on ${toolArgs.serial.trim()}` : "";
  const pkg = typeof toolArgs.package === "string" && toolArgs.package.trim() ? ` (${toolArgs.package.trim()})` : "";
  if (canonicalTool === "adb_clear_logcat") {
    return {
      decision: "force_ask",
      reason: `Confirm clearing Android logcat buffers${serial} via ${canonicalTool}.`
    };
  }
  if (toolArgs.allowSystemUi === true) {
    return {
      decision: "force_ask",
      reason: `Confirm ${canonicalTool}${serial}${pkg} with allowSystemUi=true (targets a system window outside the app).`
    };
  }
  return {
    decision: "ask",
    reason: `Confirm mutating Android ADB action ${canonicalTool}${serial}${pkg}.`
  };
}
async function evaluatePreToolUse(payload, deps = {}) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return ALLOW;
  }
  const record = payload;
  const toolName = extractToolName(record);
  if (!toolName) {
    return ALLOW;
  }
  const args = extractToolArgs(record);
  const normalizedTool = toolName.toLowerCase();
  if (normalizedTool === "run_command" || normalizedTool === "bash") {
    const command = firstNonEmptyString(args.CommandLine, args.commandLine, args.command, args.cmd);
    if (!command.trim()) {
      return ALLOW;
    }
    const bashDecision = classifyBashCommand(command);
    if (bashDecision.kind === "deny") {
      return { decision: "deny", reason: bashDecision.reason };
    }
    if (bashDecision.kind === "confirm") {
      return { decision: "ask", reason: bashDecision.reason };
    }
    const readFn = deps.readFile ?? ((filePath) => readFile(filePath, "utf8"));
    const cwd = extractCwd(record, args, deps);
    const scriptDecision = await classifyScriptInvocation({
      fs: { read: readFn },
      session: { cwd: () => cwd }
    }, command);
    if (scriptDecision.kind === "deny") {
      return { decision: "deny", reason: scriptDecision.reason };
    }
    if (scriptDecision.kind === "confirm") {
      return { decision: "ask", reason: scriptDecision.reason };
    }
    return ALLOW;
  }
  if (normalizedTool === "call_mcp_tool" || normalizedTool === "mcp_tool") {
    const serverName = firstNonEmptyString(args.ServerName, args.serverName, args.server_name).trim();
    const mcpToolName = firstNonEmptyString(args.ToolName, args.toolName, args.tool_name).trim();
    if (!mcpToolName) {
      return ALLOW;
    }
    const mcpArgs = asRecord(args.Arguments ?? args.arguments);
    return evaluateMcpTool(mcpToolName, mcpArgs, serverName);
  }
  return evaluateMcpTool(toolName, args);
}
async function readStdinText() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  return Buffer.concat(chunks).toString("utf8");
}
async function main() {
  let decision = ALLOW;
  try {
    const raw = await readStdinText();
    if (raw.trim().length > 0) {
      const parsed = JSON.parse(raw);
      decision = await evaluatePreToolUse(parsed);
    }
  } catch {
    decision = ALLOW;
  }
  process.stdout.write(`${JSON.stringify(decision)}
`);
}
if (import.meta.main) {
  main().catch(() => {
    process.stdout.write(`{"decision":"allow"}
`);
  });
}
export {
  evaluatePreToolUse
};
