import type { z } from "zod";
import { RosterlintError } from "../errors.js";
import { formatZodError, RosterSchema, type NormalizedRoster, type RosterInput } from "../schema/roster.js";
import { asRecord } from "../util/parse.js";

/** Validates what an adapter collected and fills in defaults. */
export function buildRoster(adapterId: string, input: RosterInput): NormalizedRoster {
  const parsed = RosterSchema.safeParse({ ...input, adapters: [adapterId] });
  if (!parsed.success) throw new RosterlintError(`${adapterId}: ${formatZodError(parsed.error)}`);
  return parsed.data;
}

/** Validates one hand-written entry, naming the file and noting keys that would be ignored. */
export function parseEntry<S extends z.ZodObject>(
  schema: S,
  value: unknown,
  where: string,
  source: string,
  diagnostics: string[],
  line?: number,
): z.output<S> {
  const raw = asRecord(value);
  const { enabled, ...rest } = raw;
  const entry = { ...(enabled === false ? { status: "disabled" } : {}), ...rest, source, line };
  const parsed = schema.safeParse(entry);
  if (!parsed.success) throw new RosterlintError(`${source}: ${where}: ${formatZodError(parsed.error)}`);
  const unknown = Object.keys(rest).filter((key) => !(key in schema.shape));
  if (unknown.length) diagnostics.push(`${source}: ${where}: ignored unknown keys: ${unknown.join(", ")}`);
  return parsed.data;
}
