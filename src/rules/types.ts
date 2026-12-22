import type { Agent, NormalizedRoster, Routine } from "../schema/roster.js";

export type Severity = "error" | "warn";

export interface EntityRef {
  kind: "agent" | "routine" | "policy";
  id: string;
  /** Position in the roster, e.g. `agents[3]`. Unique even when ids are not. */
  key: string;
  source?: string;
}

/** What the finding asks for: fold the entities together, remove the first one, or edit in place. */
export type Action = "merge" | "cut" | "fix";

export interface RuleFinding {
  message: string;
  /** Everything involved. For `cut`, the first entry is the one to remove. */
  entities: EntityRef[];
  action: Action;
  suggestion: string;
  evidence?: string[];
  /**
   * True if registering more agents or routines could make the finding go away. The SDK holds these
   * back at registration time and reports them from `guard.audit()`.
   */
  needsFullRoster?: boolean;
}

export interface Finding extends RuleFinding {
  ruleId: string;
  ruleName: string;
  severity: Severity;
  evidence: string[];
}

export interface RuleOptions {
  RL001: {
    /** Token similarity (0-1) at which two role descriptions count as overlapping. */
    similarity: number;
    /** Outputs that several agents may legitimately write to. */
    allowSharedOutputs: string[];
  };
  RL002: {
    /** Runs closer together than this count as duplicates. */
    windowMinutes: number;
  };
  RL003: {
    /** Polling more often than this is flagged. */
    minIntervalMinutes: number;
    /** Agent or routine ids that may poll faster. */
    allow: string[];
  };
  RL004: {
    /** Governance fields that must be present. */
    require: ("owner" | "escalation" | "approval")[];
  };
  RL005: Record<string, never>;
  RL006: Record<string, never>;
}

export interface RuleContext {
  roster: NormalizedRoster;
  options: RuleOptions;
}

export interface Rule {
  /** Stable id, `RL` plus three digits. */
  id: string;
  /** Kebab-case name shown next to the id. */
  name: string;
  description: string;
  severity: Severity;
  /** Must be deterministic: no clock, randomness, disk or network. */
  check(context: RuleContext): RuleFinding[];
}

export interface Indexed<T> {
  item: T;
  ref: EntityRef;
}

export function agentsOf(roster: NormalizedRoster): Indexed<Agent>[] {
  return roster.agents.map((item, i) => ({
    item,
    ref: { kind: "agent", id: item.id, key: `agents[${i}]`, source: item.source },
  }));
}

export function routinesOf(roster: NormalizedRoster): Indexed<Routine>[] {
  return roster.routines.map((item, i) => ({
    item,
    ref: { kind: "routine", id: item.id, key: `routines[${i}]`, source: item.source },
  }));
}

export const listIds = (refs: { id: string }[]) => refs.map((r) => `"${r.id}"`).join(", ");
