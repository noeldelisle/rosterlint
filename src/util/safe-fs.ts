import { promises as fs, realpathSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { createIgnore, matchesGlob } from "./glob.js";

export const IGNORE_FILE = ".rosterlintignore";
const MAX_BYTES = 1024 * 1024;

/** Never opened, whatever an adapter allowlists. */
const DENIED_NAMES = [
  /^\.env/i,
  /^\.(netrc|npmrc|pypirc|pgpass|git-credentials)$/i,
  /^(credentials?|secrets?|cookies?)(\.(json|ya?ml|toml|txt|ini))?$/i,
  /^id_(rsa|dsa|ecdsa|ed25519)/i,
  /\.(pem|key|p12|pfx|keystore|jks|kdbx)$/i,
  /\.(db|sqlite3?|db3|ldb)(-(wal|shm|journal))?$/i,
];

export function isDenied(relPath: string): boolean {
  return relPath.split(/[\\/]/).some((part) => DENIED_NAMES.some((re) => re.test(part)));
}

/** True if a file that is read by its fixed name, such as the config, is really a link to a protected one. */
export async function linksToDenied(rootDir: string, name: string): Promise<boolean> {
  try {
    return isDenied(relative(await fs.realpath(rootDir), await fs.realpath(join(rootDir, name))));
  } catch {
    return false; // Missing, so there is nothing to protect.
  }
}

export interface SafeFsOptions {
  /** Globs, relative to the root, that the adapter may read. Nothing else can be opened. */
  allow: readonly string[];
  /** Extra ignore patterns on top of .rosterlintignore. */
  ignore?: readonly string[];
  /** Directories that `**` does not descend into, by name (`node_modules`) or path (`.claude/worktrees`). */
  skipDirs?: readonly string[];
}

export interface SafeFs {
  /** Allowlisted, non-ignored files that exist, sorted. */
  files(): Promise<string[]>;
  exists(relPath: string): Promise<boolean>;
  /** Contents, or `undefined` if the file is missing, ignored, denied or not allowlisted. */
  read(relPath: string): Promise<string | undefined>;
  /** Size in bytes and symlink-free path relative to the root. `undefined` whenever `read` is. */
  stat(relPath: string): Promise<{ bytes: number; realPath: string } | undefined>;
  /** Files that matched the allowlist but were refused. */
  readonly skipped: string[];
}

/** The only way adapters touch the disk. Enforces allowlist, denylist, ignore file and root. */
export async function createSafeFs(rootDir: string, options: SafeFsOptions): Promise<SafeFs> {
  const skipped: string[] = [];
  let ignoreFile = "";
  if (await linksToDenied(rootDir, IGNORE_FILE)) skipped.push(`skipped ${IGNORE_FILE}: protected file name`);
  else ignoreFile = await fs.readFile(join(rootDir, IGNORE_FILE), "utf8").catch(() => "");
  const ignored = createIgnore([...ignoreFile.split(/\r?\n/), ...(options.ignore ?? [])]);
  let realRoot = rootDir;
  try {
    realRoot = realpathSync(rootDir);
  } catch {
    // A missing root simply has no files.
  }

  const note = (message: string) => {
    if (!skipped.includes(message)) skipped.push(message);
  };

  /** Resolves symlinks and re-checks, so a link cannot point an allowed name at a secret. */
  async function resolve(relPath: string): Promise<string | undefined> {
    if (!options.allow.some((glob) => matchesGlob(relPath, glob)) || ignored(relPath)) return undefined;
    let real: string;
    try {
      real = await fs.realpath(join(rootDir, relPath));
    } catch {
      return undefined;
    }
    const inside = relative(realRoot, real);
    if (isDenied(relPath) || isDenied(inside) || isDenied(basename(real))) {
      note(`skipped ${relPath}: protected file name`);
      return undefined;
    }
    if (inside === ".." || inside.startsWith(`..${sep}`)) {
      note(`skipped ${relPath}: links outside the roster root`);
      return undefined;
    }
    const stat = await fs.stat(real);
    if (!stat.isFile()) return undefined;
    if (stat.size > MAX_BYTES) {
      note(`skipped ${relPath}: larger than 1 MiB`);
      return undefined;
    }
    return real;
  }

  async function walk(dir: string, recursive: boolean): Promise<string[]> {
    const entries = await fs.readdir(join(rootDir, dir), { withFileTypes: true }).catch(() => []);
    const found: string[] = [];
    for (const entry of entries) {
      const rel = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        const skip = options.skipDirs?.some((d) => `/${rel}`.endsWith(`/${d}`));
        if (recursive && !skip) found.push(...(await walk(rel, true)));
      } else found.push(rel);
    }
    return found;
  }

  return {
    skipped,
    async files() {
      const candidates = new Set<string>();
      const walked = new Set<string>();
      for (const glob of options.allow) {
        // Walk only the fixed directory prefix of each glob, and each prefix once.
        const fixed = glob.split("/").slice(0, -1).filter((part) => !part.includes("*"));
        if (!glob.includes("*")) {
          candidates.add(glob);
          continue;
        }
        const recursive = glob.includes("**");
        const key = `${recursive}:${fixed.join("/")}`;
        if (walked.has(key)) continue;
        walked.add(key);
        for (const f of await walk(fixed.join("/"), recursive)) candidates.add(f);
      }
      const out: string[] = [];
      for (const file of [...candidates].sort()) if (await resolve(file)) out.push(file);
      return out;
    },
    async exists(relPath) {
      return (await resolve(relPath)) !== undefined;
    },
    async read(relPath) {
      const real = await resolve(relPath);
      return real === undefined ? undefined : (await fs.readFile(real, "utf8")).replace(/^\uFEFF/, "");
    },
    async stat(relPath) {
      const real = await resolve(relPath);
      if (real === undefined) return undefined;
      return { bytes: (await fs.stat(real)).size, realPath: relative(realRoot, real).split(sep).join("/") };
    },
  };
}
