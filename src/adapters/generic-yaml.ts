import { z } from "zod";
import { RosterlintError } from "../errors.js";
import { AgentSchema, formatZodError, RoutineSchema } from "../schema/roster.js";
import { parseData } from "../util/parse.js";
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

    const parsed = FileSchema.safeParse(parseData((await fs.read(source)) ?? "", source) ?? {});
    if (!parsed.success) throw new RosterlintError(`${source}: ${formatZodError(parsed.error)}`);
    const { name, policies, agents, routines } = parsed.data;
    const diagnostics: string[] = [];
    return buildRoster("generic-yaml", {
      name,
      policies: (policies ?? []).map((p, i) => {
        const policy = typeof p === "string" ? { text: p } : p;
        return { id: `policy-${i + 1}`, ...policy, source };
      }),
      agents: (agents ?? []).map((a, i) => parseEntry(AgentSchema, a, `agents.${i}`, source, diagnostics)),
      routines: (routines ?? []).map((r, i) => parseEntry(RoutineSchema, r, `routines.${i}`, source, diagnostics)),
      diagnostics: [...diagnostics, ...fs.skipped],
    });
  },
};
