import { promises as fs } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { RosterlintError } from "../errors.js";
import type { NormalizedRoster } from "../schema/roster.js";
import { agentsMd } from "./agents-md.js";
import { claudeCode } from "./claude-code.js";
import { genericYaml, ROSTER_FILES } from "./generic-yaml.js";
import { instructionFiles } from "./instruction-files.js";
import type { Adapter, AdapterOptions } from "./types.js";

export const adapters: readonly Adapter[] = [genericYaml, claudeCode, agentsMd, instructionFiles];

export interface LoadOptions extends AdapterOptions {
  /** Adapter id to use. Default: every adapter that detects its files, merged into one roster. */
  adapter?: string;
  /** Extra adapters to consider, for formats that do not ship with rosterlint. */
  extraAdapters?: readonly Adapter[];
}

export interface RosterLocation {
  rootDir: string;
  /** Set when the path named a file that belongs to one adapter. */
  adapter?: string;
}

/** Accepts a directory, or a roster file such as `roster.yaml` or `AGENTS.md`. */
export async function locateRoster(path: string): Promise<RosterLocation> {
  const full = resolve(path);
  const stat = await fs.stat(full).catch(() => undefined);
  if (!stat) throw new RosterlintError(`path not found: ${path}`);
  if (stat.isDirectory()) return { rootDir: full };
  const name = basename(full);
  if (ROSTER_FILES.includes(name)) return { rootDir: dirname(full), adapter: "generic-yaml" };
  if (name === "AGENTS.md") return { rootDir: dirname(full), adapter: "agents-md" };
  throw new RosterlintError(`not a roster file: ${path} (pass a directory, ${ROSTER_FILES.join(", ")} or AGENTS.md)`);
}

export async function loadRoster(path: string, options: LoadOptions = {}): Promise<NormalizedRoster> {
  const location = await locateRoster(path);
  const { rootDir } = location;
  const wanted = options.adapter ?? location.adapter;
  const known = [...adapters, ...(options.extraAdapters ?? [])];
  let chosen: Adapter[];
  if (wanted) {
    chosen = known.filter((a) => a.id === wanted);
    if (!chosen.length) {
      throw new RosterlintError(`unknown adapter "${wanted}" (available: ${known.map((a) => a.id).join(", ")})`);
    }
  } else {
    const detected = await Promise.all(known.map((a) => a.detect(rootDir, options)));
    chosen = known.filter((_, i) => detected[i]);
    if (!chosen.length) {
      throw new RosterlintError(
        `no roster found in ${path} (looked for ${ROSTER_FILES.join(", ")}, .claude/agents/*.md, AGENTS.md, CLAUDE.md)`,
      );
    }
  }
  const rosters: NormalizedRoster[] = [];
  for (const adapter of chosen) rosters.push(await adapter.load(rootDir, options));
  return {
    name: rosters.find((r) => r.name)?.name,
    adapters: rosters.flatMap((r) => r.adapters),
    policies: rosters.flatMap((r) => r.policies),
    agents: rosters.flatMap((r) => r.agents),
    routines: rosters.flatMap((r) => r.routines),
    integrations: rosters.flatMap((r) => r.integrations),
    // Two adapters may read the same file, and then report the same problem with it.
    instructionFiles: [...new Map(rosters.flatMap((r) => r.instructionFiles).map((f) => [f.path, f])).values()],
    diagnostics: [...new Set(rosters.flatMap((r) => r.diagnostics))],
  };
}
