import type { Decision, Report, Verdict } from "../engine.js";
import { plural } from "../util/text.js";

export const DECISIONS: Decision[] = ["keep", "merge", "cut"];

export { plural };

const number = (n: number) => n.toLocaleString("en-US");

export function rosterSize({ summary: s }: Report): string {
  const files = s.instructionFiles ? `, ${plural(s.instructionFiles, "instruction file")}` : "";
  return `${plural(s.agents, "agent")}, ${plural(s.routines, "routine")}${files}`;
}

/** Rows for a "tokens" table. Empty if applying the report would change nothing. */
export function savingsRows({ tokens }: Report): { label: string; before: string; after: string; change: string }[] {
  return ([["definitions", tokens.definitions], ["scheduled runs, per month", tokens.scheduledPerMonth]] as const)
    .filter(([, t]) => t.before !== t.after)
    .map(([label, { before, after }]) => {
      const percent = Math.round((Math.abs(after - before) / before) * 100);
      return { label, before: number(before), after: number(after), change: `${after < before ? "-" : "+"}${percent}%` };
    });
}

export const SAVINGS_NOTE =
  "Estimate: 4 characters per token, roster text only. Assumes merged prompts go away and polling slows to the RL003 minimum.";

/** The part of a verdict that says what to do, e.g. `into "pr-reviewer"`. */
export function verdictNote(v: Verdict): string {
  if (v.mergeInto) return `into ${v.mergeInto}`;
  if (v.absorbs) return `absorbs ${v.absorbs.join(", ")}`;
  return "";
}
