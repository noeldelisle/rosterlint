import type { Verdict } from "./engine.js";
import type { Finding, RuleOptions } from "./rules/types.js";
import type { Agent, NormalizedRoster, Routine } from "./schema/roster.js";
import { parseSchedule, pollingInterval, runsPerMonth } from "./util/schedule.js";

/** Rule of thumb for English prose. Real tokenizers differ by model. */
const CHARS_PER_TOKEN = 4;

export interface BeforeAfter {
  before: number;
  after: number;
}

/**
 * Counts only text in the roster: what an agent fetches, calls and writes comes on top. Assumes that
 * a merged agent's prompt goes away entirely, so any of it you carry over reduces the saving.
 */
export interface TokenEstimate {
  /** Size of all agent and routine definitions together. */
  definitions: BeforeAfter;
  /** Definition text sent by scheduled runs in a 30-day month. */
  scheduledPerMonth: BeforeAfter;
}

function definitionTokens(item: Agent | Routine): number {
  const parts =
    "instructions" in item
      ? // Some adapters copy the first paragraph of the prompt into the description.
        [item.instructions.includes(item.description) ? "" : item.description, item.instructions, ...item.rules,
         ...item.responsibilities, ...item.keywords, ...item.tasks]
      : [item.description, ...item.sources, ...item.outputs];
  return Math.ceil(parts.filter(Boolean).join("\n").length / CHARS_PER_TOKEN);
}

/** The prompt cost of a roster before and after its merge, cut and polling findings are applied. */
export function estimateTokens(
  roster: NormalizedRoster,
  verdicts: readonly Verdict[],
  findings: readonly Finding[],
  options: RuleOptions,
): TokenEstimate {
  const keptKeys = new Set(verdicts.filter((v) => v.verdict === "keep").map((v) => v.key));
  const polling = new Set(findings.filter((f) => f.ruleId === "RL003").flatMap((f) => f.entities.map((e) => e.key)));
  const agents = roster.agents.map((item, i) => ({ item, key: `agents[${i}]`, tokens: definitionTokens(item) }));
  const routines = roster.routines.map((item, i) => ({ item, key: `routines[${i}]`, tokens: definitionTokens(item) }));

  const definitions = { before: 0, after: 0 };
  for (const { key, tokens } of [...agents, ...routines]) {
    definitions.before += tokens;
    if (keptKeys.has(key)) definitions.after += tokens;
  }

  /** Runs a month now, and once polling is slowed to the minimum interval. */
  const runs = (text: string, key: string): BeforeAfter => {
    const schedule = parseSchedule(text);
    const before = runsPerMonth(schedule);
    const every = pollingInterval(schedule) ?? Infinity;
    const slowdown = polling.has(key) ? Math.min(1, every / options.RL003.minIntervalMinutes) : 1;
    return { before, after: before * slowdown };
  };
  /** Tokens of the agent that a routine runs now, and of the one that takes over after merging. */
  const runner = (id: string | undefined): BeforeAfter => {
    const now = agents.find((a) => a.item.id === id);
    if (!now) return { before: 0, after: 0 };
    const heir = verdicts.find((v) => v.key === now.key)?.mergeInto;
    const next = heir === undefined ? now : agents.find((a) => a.item.id === heir && keptKeys.has(a.key));
    return { before: now.tokens, after: next?.tokens ?? 0 };
  };

  const scheduled = { before: 0, after: 0 };
  const add = (key: string, count: BeforeAfter, prompt: BeforeAfter) => {
    scheduled.before += count.before * prompt.before;
    if (keptKeys.has(key)) scheduled.after += count.after * prompt.after;
  };
  for (const { item, key, tokens } of routines) {
    if (item.status !== "active" || !item.schedule) continue;
    const agent = runner(item.agent ?? roster.agents.find((a) => a.routines.includes(item.id))?.id);
    add(key, runs(item.schedule, key), { before: agent.before + tokens, after: agent.after + tokens });
  }
  for (const { item, key, tokens } of agents) {
    if (item.status !== "active") continue;
    for (const trigger of item.triggers) add(key, runs(trigger, key), { before: tokens, after: tokens });
  }
  return {
    definitions,
    scheduledPerMonth: { before: Math.round(scheduled.before), after: Math.round(scheduled.after) },
  };
}
