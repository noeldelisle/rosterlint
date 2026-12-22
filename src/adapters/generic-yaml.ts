import { z } from "zod";
import { RosterlintError } from "../errors.js";
import { AgentSchema, formatZodError, RoutineSchema } from "../schema/roster.js";
import { findIdLine, lineAt, parseData } from "../util/parse.js";
import { createSafeFs } from "../util/safe-fs.js";
import { buildRoster, parseEntry } from "./build.js";
import type { Adapter, AdapterOptions } from "./types.js";

export const ROSTER_FILES = ["roster.yaml", "roster.yml", "roster.json"];

const FileSchema = z.strictObject({
  version: z.literal(1).optional(),
  name: z.string().optional(),
  policies: z
    .array(z.union([z.string(), z.strictObject({ id: z.string().optional(), text: z.string() })]))
    .nullish(),
  agents: z.array(z.record(z.string(), z.unknown())).nullish(),
  routines: z.array(z.record(z.string(), z.unknown())).nullish(),
});

const open = (rootDir: string, options?: AdapterOptions) =>
  createSafeFs(rootDir, { allow: ROSTER_FILES, ignore: options?.ignore });

/** The open `roster.yaml` / `roster.json` format. */
export const genericYaml: Adapter = {
  id: "generic-yaml",
  async detect(rootDir, options) {
    return (await (await open(rootDir, options)).files()).length > 0;
  },
  async load(rootDir, options) {
    const fs = await open(rootDir, options);
    const files = await fs.files();
    if (files.length > 1) {
      throw new RosterlintError(`found ${files.join(" and ")}; keep only one roster file`);
    }
    const source = files[0];
    if (!source) throw new RosterlintError(`no roster file (${ROSTER_FILES.join(", ")}) in ${rootDir}`);

    const text = (await fs.read(source)) ?? "";
    const parsed = FileSchema.safeParse(parseData(text, source) ?? {});
    if (!parsed.success) throw new RosterlintError(`${source}: ${formatZodError(parsed.error)}`);
    const { name, policies, agents, routines } = parsed.data;
    const diagnostics: string[] = [];
    const lineOf = (section: string, entries: Record<string, unknown>[], i: number) => {
      const id = String(entries[i].id);
      const earlier = entries.slice(0, i).filter((e) => String(e.id) === id).length;
      return findIdLine(text, section, id, earlier);
    };
    return buildRoster("generic-yaml", {
      name,
      policies: (policies ?? []).map((p, i) => {
        const policy = typeof p === "string" ? { text: p } : p;
        const at = text.indexOf(policy.text);
        return { id: `policy-${i + 1}`, ...policy, source, line: at < 0 ? undefined : lineAt(text, at) };
      }),
      agents: (agents ?? []).map((a, i, all) =>
        parseEntry(AgentSchema, a, `agents.${i}`, source, diagnostics, lineOf("agents", all, i)),
      ),
      routines: (routines ?? []).map((r, i, all) =>
        parseEntry(RoutineSchema, r, `routines.${i}`, source, diagnostics, lineOf("routines", all, i)),
      ),
      diagnostics: [...diagnostics, ...fs.skipped],
    });
  },
};
