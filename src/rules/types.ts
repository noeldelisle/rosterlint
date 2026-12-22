import type { Agent, InstructionFile, NormalizedRoster, Routine } from "../schema/roster.js";

export type Severity = "error" | "warn";

export interface EntityRef {
  kind: "agent" | "routine" | "policy" | "file";
  id: string;
  /** Position in the roster, e.g. `agents[3]`. Unique even when ids are not. */
  key: string;
  source?: string;
  /** 1-based line in `source`, when known. */
  line?: number;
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
  /** Set to report this finding as a warning even if the rule's level is `error`. */
  severity?: "warn";
}

export interface Finding extends Omit<RuleFinding, "severity"> {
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
  RL007: {
    /** Shared sentences at which two instruction files count as copies of each other. */
    minRepeated: number;
  };
  RL008: {
    /** Codex's `project_doc_max_bytes`. */
    maxBytes: number;
    /** Share of `maxBytes` (0-1) at which to warn. */
    warnAt: number;
  };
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
    ref: { kind: "agent", id: item.id, key: `agents[${i}]`, source: item.source, line: item.line },
  }));
}

export function routinesOf(roster: NormalizedRoster): Indexed<Routine>[] {
  return roster.routines.map((item, i) => ({
    item,
    ref: { kind: "routine", id: item.id, key: `routines[${i}]`, source: item.source, line: item.line },
  }));
}

export function instructionFilesOf(roster: NormalizedRoster): Indexed<InstructionFile>[] {
  return roster.instructionFiles.map((item, i) => ({
    item,
    ref: { kind: "file", id: item.path, key: `instructionFiles[${i}]`, source: item.target ?? item.path, line: 1 },
  }));
}

export const listIds = (refs: { id: string }[]) => refs.map((r) => `"${r.id}"`).join(", ");
