import { realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type WorkspaceStatFn = (path: string, options: { resolve: true }) => Promise<{ realPath?: string; kind?: string }>;

export type WorkspaceResolverOptions = {
  cliWorkspace?: string;
  cwd?: () => string;
};

const CWD_PROJECT_MARKERS = [
  '.git',
  'settings.gradle',
  'settings.gradle.kts',
  'build.gradle',
  'build.gradle.kts',
] as const;

async function resolveExistingDir(candidate: string): Promise<string | null> {
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  try {
    const info = await stat(trimmed);
    if (!info.isDirectory()) return null;
    return await realpath(trimmed);
  } catch {
    return null;
  }
}

async function hasProjectMarker(dirPath: string): Promise<boolean> {
  for (const marker of CWD_PROJECT_MARKERS) {
    try {
      await stat(join(dirPath, marker));
      return true;
    } catch {
      // Marker not present.
    }
  }
  return false;
}

/**
 * Resolves the active Android workspace root according to priority:
 * 1. explicit `workspace` argument (validated existing directory)
 * 2. MCP `roots/list` (`file://` URIs, first existing directory)
 * 3. CLI `--workspace` / `ADB_WORKSPACE` (existing directory)
 * 4. `cwd` fallback only when a Git/Gradle project marker exists, otherwise `null` (no-workspace mode)
 */
export class WorkspaceResolver {
  private readonly cliWorkspace: string;
  private readonly getCwd: () => string;
  private roots: string[] = [];

  constructor(options: WorkspaceResolverOptions = {}) {
    this.cliWorkspace = options.cliWorkspace?.trim() ?? '';
    this.getCwd = options.cwd ?? (() => process.cwd());
  }

  setRoots(uris: readonly string[]): void {
    this.roots = [...uris];
  }

  getRoots(): string[] {
    return [...this.roots];
  }

  async resolve(explicitWorkspace?: string): Promise<string | null> {
    const explicit = explicitWorkspace?.trim();
    if (explicit) {
      const resolved = await resolveExistingDir(explicit);
      if (!resolved) {
        throw new Error(`Workspace directory does not exist or is not a directory: ${explicit}`);
      }
      return resolved;
    }

    for (const uri of this.roots) {
      if (!uri.startsWith('file://')) continue;
      let localPath: string;
      try {
        localPath = fileURLToPath(uri);
      } catch {
        continue;
      }
      const resolved = await resolveExistingDir(localPath);
      if (resolved) return resolved;
    }

    if (this.cliWorkspace) {
      const resolved = await resolveExistingDir(this.cliWorkspace);
      if (resolved) return resolved;
    }

    const cwd = await resolveExistingDir(this.getCwd());
    if (cwd && (await hasProjectMarker(cwd))) {
      return cwd;
    }

    return null;
  }
}

/**
 * Returns the canonical persistence key for a resolved workspace root, or `'__global__'` in no-workspace mode.
 */
export async function storeKeyForWorkspace(
  root: string | null,
  statFn?: WorkspaceStatFn,
): Promise<string> {
  if (!root || !root.trim()) return '__global__';
  if (statFn) {
    const result = await statFn(root, { resolve: true });
    if (result.realPath) return result.realPath;
  }
  return realpath(root);
}
