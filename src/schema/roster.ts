import { z } from "zod";

const tidy = (items: string[]) => items.map((s) => s.trim()).filter(Boolean);
const textOrList = z.union([z.string(), z.array(z.string())], { error: "expected a string or a list of strings" });

/** Accepts `"a, b"` or `["a", "b"]` and normalizes to a trimmed string array. */
const stringList = textOrList.nullish().transform((v) => tidy(typeof v === "string" ? v.split(",") : (v ?? [])));

/** Like `stringList`, but keeps a lone string whole: commas are normal inside a sentence. */
const sentenceList = textOrList.nullish().transform((v) => tidy(typeof v === "string" ? [v] : (v ?? [])));

const optionalText = z
  .string()
  .trim()
  .nullish()
  .transform((v) => v || undefined);

const text = z
  .string()
  .nullish()
  .transform((v) => v?.trim() ?? "");

export const StatusSchema = z.enum(["active", "paused", "disabled"]);
export type Status = z.infer<typeof StatusSchema>;

const governance = {
  /** Who is accountable for this entity. */
  owner: optionalText,
  /** Who or what it escalates to when it is stuck. */
  escalation: optionalText,
  /** What it may not do without a human. */
  approval: optionalText,
};

export const AgentSchema = z.object({
  id: z.string().trim().min(1),
  name: optionalText,
  description: text,
  /** Full prompt / instruction body. Scanned for standing rules. */
  instructions: text,
  /** Short standing rules, one per entry. */
  rules: sentenceList,
  responsibilities: stringList,
  keywords: stringList,
  /** Channels, repos, files or other targets this agent writes to. */
  outputs: stringList,
  /** What wakes the agent up: `event: pr.opened`, a schedule, or `on-demand`. */
  triggers: stringList,
  tasks: stringList,
  /** Ids of the routines this agent runs. */
  routines: stringList,
  status: StatusSchema.default("active"),
  ...governance,
  /** File the agent was loaded from, relative to the roster root. */
  source: optionalText,
  /** 1-based line in `source` where the definition starts. */
  line: z.number().int().positive().optional(),
});

export const RoutineSchema = z.object({
  id: z.string().trim().min(1),
  name: optionalText,
  description: text,
  /** Id of the agent that runs this routine. */
  agent: optionalText,
  /** Cron expression or a phrase such as `every 15m` or `daily at 09:00`. */
  schedule: optionalText,
  /** Event that fires the routine, as an alternative to `schedule`. */
  trigger: optionalText,
  /** Feeds, repos or inboxes the routine reads. */
  sources: stringList,
  outputs: stringList,
  status: StatusSchema.default("active"),
  ...governance,
  source: optionalText,
  /** 1-based line in `source` where the definition starts. */
  line: z.number().int().positive().optional(),
});

export const PolicySchema = z.object({
  id: z.string().trim().min(1),
  text: z.string().trim().min(1),
  source: optionalText,
  /** 1-based line in `source` where the definition starts. */
  line: z.number().int().positive().optional(),
});

/** A file that coding agents load by name, such as `AGENTS.md` or `CLAUDE.md`. */
export const InstructionFileSchema = z.object({
  /** Path relative to the roster root, with forward slashes. */
  path: z.string().min(1),
  /** Size on disk, which is what tools measure their limits in. */
  bytes: z.number().int().nonnegative(),
  text: z.string(),
  /** Where the content lives if `path` is a symlink. */
  target: z.string().optional(),
});

export const IntegrationSchema = z.object({
  name: z.string().trim().min(1),
  source: optionalText,
});

export const RosterSchema = z.object({
  name: optionalText,
  /** Ids of the adapters that contributed to this roster. */
  adapters: z.array(z.string()).default([]),
  /** Fleet-wide standing rules that bind every agent. */
  policies: z.array(PolicySchema).default([]),
  agents: z.array(AgentSchema).default([]),
  routines: z.array(RoutineSchema).default([]),
  /** Connected tool servers, by name only. */
  integrations: z.array(IntegrationSchema).default([]),
  /** Instruction files from the whole project tree. */
  instructionFiles: z.array(InstructionFileSchema).default([]),
  /** Non-fatal loading notes: skipped files, unknown keys, lenient parses. */
  diagnostics: z.array(z.string()).default([]),
});

export type Agent = z.output<typeof AgentSchema>;
export type AgentSpec = z.input<typeof AgentSchema>;
export type Routine = z.output<typeof RoutineSchema>;
export type RoutineSpec = z.input<typeof RoutineSchema>;
export type Policy = z.output<typeof PolicySchema>;
export type InstructionFile = z.output<typeof InstructionFileSchema>;
export type NormalizedRoster = z.output<typeof RosterSchema>;
export type RosterInput = z.input<typeof RosterSchema>;

export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((i) => `${i.path.length ? i.path.join(".") : "(root)"}: ${i.message}`)
    .join("; ");
}
