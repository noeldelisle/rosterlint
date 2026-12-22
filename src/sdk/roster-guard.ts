import type { RosterlintConfig } from "../config.js";
import { lintRoster, type Report } from "../engine.js";
import { RosterlintError } from "../errors.js";
import type { Finding, Rule } from "../rules/types.js";
import {
  AgentSchema,
  formatZodError,
  RosterSchema,
  RoutineSchema,
  type AgentSpec,
  type NormalizedRoster,
  type RosterInput,
  type RoutineSpec,
} from "../schema/roster.js";
import { sanitize } from "../util/redact.js";

/**
 * - `observe`: record findings, stay silent
 * - `warn`: record and log findings
 * - `enforce`: log findings and throw on blocking ones
 */
export type GuardMode = "observe" | "warn" | "enforce";

export interface GuardDecision {
  /** Whether the registration stands. Always true outside `enforce`. */
  allowed: boolean;
  /** Whether `enforce` would have refused it. */
  blocking: boolean;
  findings: Finding[];
}

/** JSON-serializable, one per registration or audit. v0.2's NDJSON ledger will store these. */
export interface GuardEvent {
  type: "register-agent" | "register-routine" | "audit";
  /** Id of the agent or routine; absent for `audit`. */
  id?: string;
  mode: GuardMode;
  decision: GuardDecision;
}

export interface RosterGuardOptions {
  /** Default: `warn`. */
  mode?: GuardMode;
  /** Same shape as the config file. With `strict`, warnings block too. */
  config?: RosterlintConfig;
  /** Fleet-wide standing rules that every agent is checked against. */
  policies?: string[];
  /** A roster to start from, for example the result of `loadRoster()`. */
  roster?: RosterInput;
  extraRules?: readonly Rule[];
  /** Called for each registration and audit, in every mode. */
  onEvent?: (event: GuardEvent) => void;
  /** Where `warn` and `enforce` write. Default: `console.warn`. */
  logger?: (message: string) => void;
}

export interface RosterGuard {
  readonly mode: GuardMode;
  /** Checks an agent against everything registered so far. */
  registerAgent(spec: AgentSpec): GuardDecision;
  registerRoutine(spec: RoutineSpec): GuardDecision;
  /** Checks the whole roster. Call once at the end of boot. */
  audit(): Report;
  /** A copy of the current roster. */
  roster(): NormalizedRoster;
}

export class RosterGuardError extends RosterlintError {
  override name = "RosterGuardError";
  constructor(
    message: string,
    readonly findings: Finding[],
  ) {
    super(message);
  }
}

const describe = (f: Finding) => `${f.ruleId}-${f.ruleName}: ${f.message}`;

export function createRosterGuard(options: RosterGuardOptions = {}): RosterGuard {
  const { mode = "warn", config, extraRules, onEvent, logger = (m) => console.warn(m) } = options;
  if (!["observe", "warn", "enforce"].includes(mode)) throw new RosterlintError(`unknown guard mode "${mode}"`);

  const initial = RosterSchema.safeParse({
    ...options.roster,
    policies: [
      ...(options.roster?.policies ?? []),
      ...(options.policies ?? []).map((text, i) => ({ id: `guard-policy-${i + 1}`, text })),
    ],
  });
  if (!initial.success) throw new RosterlintError(`invalid roster: ${formatZodError(initial.error)}`);
  let roster: NormalizedRoster = initial.data;
  const lint = (candidate: NormalizedRoster) => lintRoster(candidate, { config, extraRules });
  // Surfaces a bad config or policy at boot instead of on the first registration.
  lint(roster);

  function settle(type: GuardEvent["type"], id: string | undefined, findings: Finding[]): GuardDecision {
    const blocking = findings.some((f) => f.severity === "error" || config?.strict === true);
    const decision: GuardDecision = { allowed: !(blocking && mode === "enforce"), blocking, findings };
    if (mode !== "observe") for (const f of findings) logger(`[rosterlint] ${f.severity} ${describe(f)}`);
    onEvent?.({ type, ...(id === undefined ? {} : { id: sanitize(id) }), mode, decision });
    return decision;
  }

  function refuse(what: string, findings: Finding[]): never {
    throw new RosterGuardError(`${what} blocked: ${findings.map(describe).join("; ")}`, findings);
  }

  function register(kind: "agent" | "routine", id: string, candidate: NormalizedRoster, key: string): GuardDecision {
    const findings = lint(candidate).findings.filter(
      (f) => !f.needsFullRoster && f.entities.some((e) => e.key === key),
    );
    const decision = settle(`register-${kind}`, id, findings);
    if (!decision.allowed) refuse(`${kind} "${sanitize(id)}"`, findings);
    roster = candidate;
    return decision;
  }

  return {
    mode,
    registerAgent(spec) {
      const parsed = AgentSchema.safeParse(spec);
      if (!parsed.success) throw new RosterlintError(`invalid agent: ${formatZodError(parsed.error)}`);
      const candidate = { ...roster, agents: [...roster.agents, parsed.data] };
      return register("agent", parsed.data.id, candidate, `agents[${roster.agents.length}]`);
    },
    registerRoutine(spec) {
      const parsed = RoutineSchema.safeParse(spec);
      if (!parsed.success) throw new RosterlintError(`invalid routine: ${formatZodError(parsed.error)}`);
      const candidate = { ...roster, routines: [...roster.routines, parsed.data] };
      return register("routine", parsed.data.id, candidate, `routines[${roster.routines.length}]`);
    },
    audit() {
      const report = lint(roster);
      const decision = settle("audit", undefined, report.findings);
      if (!decision.allowed) refuse("roster", report.findings);
      return report;
    },
    roster: () => structuredClone(roster),
  };
}
