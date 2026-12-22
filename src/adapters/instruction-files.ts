import { posix } from "node:path";
import type { InstructionFile } from "../schema/roster.js";
import { createSafeFs, type SafeFs } from "../util/safe-fs.js";
import { buildRoster } from "./build.js";
import type { Adapter, AdapterOptions } from "./types.js";

const NAMES = ["AGENTS.md", "AGENTS.override.md", "CLAUDE.md", "CLAUDE.local.md"];

/** Installed, generated or checked-out code, whose instruction files are not this project's. */
const SKIP_DIRS = [
  ".git", ".hg", ".svn", ".claude/worktrees", "node_modules", "vendor", ".venv", "venv", "dist", "build", "out", "target",
  "coverage", ".next", ".cache",
];

const open = (rootDir: string, options?: AdapterOptions) =>
  createSafeFs(rootDir, { allow: NAMES.map((name) => `**/${name}`), ignore: options?.ignore, skipDirs: SKIP_DIRS });

export async function readInstructionFile(fs: SafeFs, path: string): Promise<InstructionFile | undefined> {
  const [text, stat] = [await fs.read(path), await fs.stat(path)];
  if (text === undefined || !stat) return undefined;
  return { path, bytes: stat.bytes, text, ...(stat.realPath === path ? {} : { target: stat.realPath }) };
}

/** The files that Codex and Claude Code load by name, from every directory of the project. */
export const instructionFiles: Adapter = {
  id: "instruction-files",
  async detect(rootDir, options) {
    return (await (await open(rootDir, options)).files()).length > 0;
  },
  async load(rootDir, options) {
    const fs = await open(rootDir, options);
    const files = await Promise.all((await fs.files()).map((path) => readInstructionFile(fs, path)));
    return buildRoster("instruction-files", {
      name: posix.basename(rootDir.replaceAll("\\", "/")),
      instructionFiles: files.filter((f) => f !== undefined),
      diagnostics: fs.skipped,
    });
  },
};
