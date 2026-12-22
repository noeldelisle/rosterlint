import { resolveConfig, type RosterlintConfig } from "./config.js";
import { RosterlintError } from "./errors.js";
import { rules as coreRules } from "./rules/index.js";
import { agentsOf, routinesOf, type EntityRef, type Finding, type Rule } from "./rules/types.js";
import { formatZodError, RosterSchema, type Agent, type RosterInput, type Routine } from "./schema/roster.js";
import { estimateTokens, type TokenEstimate } from "./tokens.js";
import { sanitizeDeep } from "./util/redact.js";
import { parseSchedule } from "./util/schedule.js";
import { VERSION } from "./version.js";

export type Decision = "keep" | "merge" | "cut";

export interface Verdict extends EntityRef {
  verdict: Decision;
  /** For `merge`: id of the entity to fold this one into. */
  mergeInto?: string;
  /** For `keep`: ids of the entities it should absorb. */
  absorbs?: string[];
  /** Rules that flagged this entity. */
  rules: string[];
}

export interface Report {
  tool: "rosterlint";
  version: string;
  /** Version of this JSON shape. Raised only on breaking changes. */
  schemaVersion: 1;
  /** What was linted, as the caller named it. */
  target?: string;
  adapters: string[];
  summary: {
    agents: number;
    routines: number;
    instructionFiles: number;
    errors: number;
    warnings: number;
    keep: number;
    merge: number;
    cut: number;
  };
  /** What the roster costs in prompt tokens now, and if every finding were applied. */
  tokens: TokenEstimate;
  verdicts: Verdict[];
  findings: Finding[];
  diagnostics: string[];
}

export interface LintOptions {
  config?: RosterlintConfig;
  /** Extra rules to run after the built-in ones. */
  extraRules?: readonly Rule[];
  /** Label for the report header. */
  target?: string;
}

/** How well an entity is specified. The best-specified member of a group survives a merge. */
function completeness(item: Agent | Routine): number {
  const governance = [item.owner, item.escalation, item.approval].filter(Boolean).length;
  const work = "triggers" in item ? item.triggers.length + item.tasks.length + item.responsibilities.length : 0;
  return governance * 100 + Math.min(work, 50) + (item.description ? 1 : 0);
}

function decide(entities: { item: Agent | Routine; ref: EntityRef }[], findings: Finding[]): Verdict[] {
  const cut = new Set(findings.filter((f) => f.action === "cut").map((f) => f.entities[0]?.key));
  const mergeInto = new Map<string, EntityRef>();
  const absorbs = new Map<string, string[]>();
  for (const finding of findings) {
    if (finding.action !== "merge") continue;
    const members = entities
      .filter((e) => finding.entities.some((r) => r.key === e.ref.key))
      .filter((e) => !cut.has(e.ref.key) && !mergeInto.has(e.ref.key));
    if (members.length < 2) continue;
    const survivor = members.reduce((best, e) => (completeness(e.item) > completeness(best.item) ? e : best));
    for (const { ref } of members) {
      if (ref === survivor.ref) continue;
      mergeInto.set(ref.key, survivor.ref);
      absorbs.set(survivor.ref.key, [...(absorbs.get(survivor.ref.key) ?? []), ref.id]);
    }
  }
  return entities.map(({ ref }) => {
    const target = mergeInto.get(ref.key);
    return {
      ...ref,
      verdict: cut.has(ref.key) ? "cut" : target ? "merge" : "keep",
      ...(target ? { mergeInto: target.id } : {}),
      ...(!target && absorbs.has(ref.key) ? { absorbs: absorbs.get(ref.key) } : {}),
      rules: [...new Set(findings.filter((f) => f.entities.some((e) => e.key === ref.key)).map((f) => f.ruleId))],
    };
  });
}

/** Runs every enabled rule over a roster. Pure: no disk, network or clock. */
export function lintRoster(input: RosterInput, options: LintOptions = {}): Report {
  const parsed = RosterSchema.safeParse(input);
  if (!parsed.success) throw new RosterlintError(`invalid roster: ${formatZodError(parsed.error)}`);
  const roster = parsed.data;
  const { options: ruleOptions, levels } = resolveConfig(options.config);

  const findings: Finding[] = [];
  for (const rule of [...coreRules, ...(options.extraRules ?? [])]) {
    const severity = levels.get(rule.id) ?? rule.severity;
    if (severity === "off") continue;
    for (const { severity: own, ...f } of rule.check({ roster, options: ruleOptions })) {
      findings.push({ ruleId: rule.id, ruleName: rule.name, severity: own ?? severity, ...f, evidence: f.evidence ?? [] });
    }
  }
  // Stable sort: errors first, rule order preserved within each severity.
  findings.sort((a, b) => Number(a.severity === "warn") - Number(b.severity === "warn"));

  const verdicts = decide([...agentsOf(roster), ...routinesOf(roster)], findings);
  const count = (v: Decision) => verdicts.filter((x) => x.verdict === v).length;
  const unreadable = roster.routines
    .filter((r) => r.schedule && parseSchedule(r.schedule).kind === "unknown")
    .map((r) => `routine "${r.id}": schedule "${r.schedule}" not understood; timing checks skipped`);

  return sanitizeDeep<Report>({
    tool: "rosterlint",
    version: VERSION,
    schemaVersion: 1,
    ...(options.target ? { target: options.target } : {}),
    adapters: roster.adapters,
    summary: {
      agents: roster.agents.length,
      routines: roster.routines.length,
      instructionFiles: roster.instructionFiles.length,
      errors: findings.filter((f) => f.severity === "error").length,
      warnings: findings.filter((f) => f.severity === "warn").length,
      keep: count("keep"),
      merge: count("merge"),
      cut: count("cut"),
    },
    tokens: estimateTokens(roster, verdicts, findings, ruleOptions),
    verdicts,
    findings,
    diagnostics: [...roster.diagnostics, ...unreadable],
  });
}

/** `0` pass, `1` errors, `2` warnings only, in strict mode. */
export function exitCodeFor(report: Report, strict = false): 0 | 1 | 2 {
  if (report.summary.errors > 0) return 1;
  return strict && report.summary.warnings > 0 ? 2 : 0;
}
