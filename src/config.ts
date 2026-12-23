import { existsSync, promises as fs } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { RosterlintError } from "./errors.js";
import { rules } from "./rules/index.js";
import type { RuleOptions, Severity } from "./rules/types.js";
import { formatZodError } from "./schema/roster.js";
import { parseData } from "./util/parse.js";
import { linksToDenied } from "./util/safe-fs.js";

export const CONFIG_FILES = ["rosterlint.config.json", "rosterlint.config.yaml", "rosterlint.config.yml"];

const level = z.enum(["off", "warn", "error"]);

/** A rule entry is a bare level, or an object with `level` and that rule's options. */
function ruleEntry<S extends z.ZodRawShape>(shape: S) {
  return z.union([level, z.strictObject({ level: level.optional(), ...shape })]).optional();
}

const RulesSchema = z.strictObject({
  RL001: ruleEntry({
    similarity: z.number().min(0).max(1).optional(),
    allowSharedOutputs: z.array(z.string()).optional(),
  }),
  RL002: ruleEntry({ windowMinutes: z.number().min(0).optional() }),
  RL003: ruleEntry({
    minIntervalMinutes: z.number().positive().optional(),
    allow: z.array(z.string()).optional(),
  }),
  RL004: ruleEntry({ require: z.array(z.enum(["owner", "escalation", "approval"])).min(1).optional() }),
  RL005: ruleEntry({}),
  RL006: ruleEntry({}),
  RL007: ruleEntry({ minRepeated: z.number().int().min(1).optional() }),
  RL008: ruleEntry({
    maxBytes: z.number().int().positive().optional(),
    warnAt: z.number().min(0).max(1).optional(),
  }),
});

/** Lets config use either `RL003` or `RL003-polling-bloat`. */
const shortenRuleIds = (value: unknown): unknown => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const long = new Map(rules.map((r) => [`${r.id}-${r.name}`, r.id]));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [long.get(k) ?? k, v]));
};

export const ConfigSchema = z.strictObject({
  /** Adapter id to force instead of auto-detection. */
  adapter: z.string().optional(),
  /** Treat warnings as failures. */
  strict: z.boolean().optional(),
  /** Extra .rosterlintignore patterns. */
  ignore: z.array(z.string()).optional(),
  rules: z.preprocess(shortenRuleIds, RulesSchema).optional(),
});

export type RosterlintConfig = z.input<typeof ConfigSchema> & { rules?: z.input<typeof RulesSchema> };

const DEFAULTS: RuleOptions = {
  RL001: { similarity: 0.4, allowSharedOutputs: [] },
  RL002: { windowMinutes: 60 },
  RL003: { minIntervalMinutes: 120, allow: [] },
  RL004: { require: ["owner", "escalation", "approval"] },
  RL005: {},
  RL006: {},
  RL007: { minRepeated: 3 },
  RL008: { maxBytes: 32 * 1024, warnAt: 0.8 },
};

export interface ResolvedConfig {
  options: RuleOptions;
  levels: Map<string, Severity | "off">;
}

export function validateConfig(value: unknown, source = "config"): RosterlintConfig {
  const parsed = ConfigSchema.safeParse(value ?? {});
  if (!parsed.success) throw new RosterlintError(`${source}: ${formatZodError(parsed.error)}`);
  return parsed.data as RosterlintConfig;
}

export function resolveConfig(config: RosterlintConfig = {}): ResolvedConfig {
  const entries = Object.entries(validateConfig(config).rules ?? {});
  const options = structuredClone(DEFAULTS) as unknown as Record<string, object>;
  const levels = new Map<string, Severity | "off">();
  for (const [id, entry] of entries) {
    if (entry === undefined) continue;
    const { level: chosen, ...rest } = typeof entry === "string" ? { level: entry } : entry;
    if (chosen) levels.set(id, chosen);
    const given = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    options[id] = { ...options[id], ...given };
  }
  return { options: options as unknown as RuleOptions, levels };
}

/** Loads an explicit config file, or the first default one in `rootDir`, or an empty config. */
export async function loadConfig(rootDir: string, explicitPath?: string): Promise<RosterlintConfig> {
  const found = CONFIG_FILES.find((f) => existsSync(join(rootDir, f)));
  const path = explicitPath ?? (found && join(rootDir, found));
  if (!path) return {};
  // Whoever wrote the project chose this file, not the person or agent who audits it.
  if (!explicitPath && found && (await linksToDenied(rootDir, found))) {
    throw new RosterlintError(`${path} links to a protected file`);
  }
  let text: string;
  try {
    text = await fs.readFile(path, "utf8");
  } catch {
    throw new RosterlintError(`cannot read config file: ${path}`);
  }
  return validateConfig(parseData(text, path), path);
}
