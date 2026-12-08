import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..');

const HTML_TEMPLATE_PATH = join(REPO_ROOT, 'ui', 'index.html');
const CSS_PATH = join(REPO_ROOT, 'ui', 'styles.css');
const ENTRYPOINT_PATH = join(REPO_ROOT, 'ui', 'main.ts');
const OUT_HTML_PATH = join(REPO_ROOT, 'dist', 'app.html');

const WS_BOOTSTRAP_PLACEHOLDER = '<!--__ADB_WS_BOOTSTRAP__-->';
const CSS_PLACEHOLDER = '/*__ADB_CSS__*/';
const JS_PLACEHOLDER = '/*__ADB_JS__*/';

/**
 * Escapes closing `</script>` sequences inside bundled JS so inline `<script type="module">`
 * cannot terminate early when embedded inside `dist/app.html`.
 */
function escapeInlineScript(js: string): string {
  return js.replace(/<\/script/gi, '<\\/script');
}

async function main(): Promise<void> {
  const buildResult = await Bun.build({
    entrypoints: [ENTRYPOINT_PATH],
    target: 'browser',
    format: 'esm',
    minify: true,
  });

  if (!buildResult.success) {
    for (const log of buildResult.logs) {
      console.error(log);
    }
    throw new Error('Bun.build failed for ui/main.ts.');
  }

  const jsArtifact =
    buildResult.outputs.find((out) => out.kind === 'entry-point' || out.path.endsWith('.js')) ??
    buildResult.outputs[0];
  if (!jsArtifact) {
    throw new Error('Bun.build produced no JavaScript output.');
  }

  const [templateHtml, cssSource, jsBundle] = await Promise.all([
    readFile(HTML_TEMPLATE_PATH, 'utf8'),
    readFile(CSS_PATH, 'utf8'),
    jsArtifact.text(),
  ]);

  if (!templateHtml.includes(WS_BOOTSTRAP_PLACEHOLDER)) {
    throw new Error(`Template missing ${WS_BOOTSTRAP_PLACEHOLDER}.`);
  }
  if (!templateHtml.includes(CSS_PLACEHOLDER)) {
    throw new Error(`Template missing ${CSS_PLACEHOLDER}.`);
  }
  if (!templateHtml.includes(JS_PLACEHOLDER)) {
    throw new Error(`Template missing ${JS_PLACEHOLDER}.`);
  }

  const safeJs = escapeInlineScript(jsBundle);
  const finalHtml = templateHtml
    .replace(CSS_PLACEHOLDER, () => cssSource)
    .replace(JS_PLACEHOLDER, () => safeJs);

  if (!finalHtml.includes(WS_BOOTSTRAP_PLACEHOLDER)) {
    throw new Error(`Output missing ${WS_BOOTSTRAP_PLACEHOLDER}.`);
  }

  await mkdir(dirname(OUT_HTML_PATH), { recursive: true });
  await writeFile(OUT_HTML_PATH, finalHtml, 'utf8');

  const sizeKb = (Buffer.byteLength(finalHtml, 'utf8') / 1024).toFixed(1);
  console.log(`Built ${OUT_HTML_PATH} (${sizeKb} KiB)`);
}

if (import.meta.main) {
  await main();
}
