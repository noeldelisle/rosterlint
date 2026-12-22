import type { Decision, Verdict } from "../engine.js";

export const DECISIONS: Decision[] = ["keep", "merge", "cut"];

export const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

/** The part of a verdict that says what to do, e.g. `into "pr-reviewer"`. */
export function verdictNote(v: Verdict): string {
  if (v.mergeInto) return `into ${v.mergeInto}`;
  if (v.absorbs) return `absorbs ${v.absorbs.join(", ")}`;
  return "";
}
