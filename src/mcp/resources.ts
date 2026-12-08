import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AdbWsServer } from '../stream/ws-server.ts';

export const APP_RESOURCE_URI = 'ui://android-adb/app.html';
export const APP_RESOURCE_MIME = 'text/html;profile=mcp-app';
export const WS_BOOTSTRAP_PLACEHOLDER = '<!--__ADB_WS_BOOTSTRAP__-->';

const FALLBACK_APP_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Android ADB</title>
  ${WS_BOOTSTRAP_PLACEHOLDER}
</head>
<body>
  <div id="app">Android ADB panel bundle not built yet.</div>
</body>
</html>
`;

export type AppWsBootstrapConfig = {
  wsUrl: string;
  connectOrigin: string;
  token: string;
};

export type AppResourceRegistryOptions = {
  wsServer: Pick<AdbWsServer, 'wsUrl' | 'connectOrigin' | 'token'>;
  appHtmlPath?: string;
  readHtml?: (path: string) => Promise<string>;
};

function candidateHtmlPaths(configuredPath?: string): string[] {
  const candidates: string[] = [];
  if (configuredPath && configuredPath.trim()) {
    candidates.push(resolve(configuredPath.trim()));
  }
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  candidates.push(
    join(moduleDir, 'app.html'),
    resolve(moduleDir, '../dist/app.html'),
    resolve(moduleDir, '../../dist/app.html'),
    resolve(process.cwd(), 'dist/app.html'),
  );
  return [...new Set(candidates)];
}

async function loadAppHtmlTemplate(
  configuredPath: string | undefined,
  readHtml: (path: string) => Promise<string>,
): Promise<string> {
  for (const candidate of candidateHtmlPaths(configuredPath)) {
    try {
      const content = await readHtml(candidate);
      if (content && content.trim().length > 0) {
        return content;
      }
    } catch {
      // Try next candidate path.
    }
  }
  return FALLBACK_APP_HTML;
}

/**
 * Serializes the per-process WebSocket bootstrap configuration safely for inline `<script>` injection,
 * escaping `<`, `>`, `&`, U+2028, and U+2029 so no payload can break out of the script element.
 */
export function buildWsBootstrapScript(config: AppWsBootstrapConfig): string {
  const safeJson = JSON.stringify(config)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return `<script>window.__ADB_WS_CONFIG__ = ${safeJson};</script>`;
}

/**
 * Injects the inline WebSocket bootstrap script into the panel HTML template.
 */
export function injectWsBootstrapHtml(template: string, config: AppWsBootstrapConfig): string {
  const scriptTag = buildWsBootstrapScript(config);
  if (template.includes(WS_BOOTSTRAP_PLACEHOLDER)) {
    return template.replace(WS_BOOTSTRAP_PLACEHOLDER, () => scriptTag);
  }
  const headCloseIdx = template.search(/<\/head>/i);
  if (headCloseIdx !== -1) {
    return `${template.slice(0, headCloseIdx)}${scriptTag}\n${template.slice(headCloseIdx)}`;
  }
  return `${scriptTag}\n${template}`;
}

/**
 * Creates MCP `resources/list` and `resources/read` handlers for `ui://android-adb/app.html`.
 * The WebSocket server must already be bound so `_meta.ui.csp.connectDomains` advertises the exact origin.
 */
export function createResourceRegistry(options: AppResourceRegistryOptions) {
  const readHtml = options.readHtml ?? ((filePath: string) => readFile(filePath, 'utf8'));

  const buildUiMeta = () => ({
    ui: {
      csp: {
        connectDomains: [options.wsServer.connectOrigin],
      },
    },
  });

  return {
    listResources() {
      return {
        resources: [
          {
            uri: APP_RESOURCE_URI,
            name: 'Android ADB Panel',
            title: 'Android ADB',
            description: 'Interactive Android ADB side panel for devices, live screen streaming, and live logcat.',
            mimeType: APP_RESOURCE_MIME,
            _meta: buildUiMeta(),
          },
        ],
      };
    },

    async readResource(uri: string) {
      if (uri !== APP_RESOURCE_URI) {
        throw new Error(`Unknown resource URI: ${uri}`);
      }
      const template = await loadAppHtmlTemplate(options.appHtmlPath, readHtml);
      const html = injectWsBootstrapHtml(template, {
        wsUrl: options.wsServer.wsUrl,
        connectOrigin: options.wsServer.connectOrigin,
        token: options.wsServer.token,
      });
      return {
        contents: [
          {
            uri: APP_RESOURCE_URI,
            mimeType: APP_RESOURCE_MIME,
            text: html,
            _meta: buildUiMeta(),
          },
        ],
      };
    },
  };
}
