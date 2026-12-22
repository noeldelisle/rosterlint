export { createRosterGuard, RosterGuardError } from "./sdk/roster-guard.js";
export type { GuardDecision, GuardEvent, GuardMode, RosterGuard, RosterGuardOptions } from "./sdk/roster-guard.js";
export type { DispatchContext, HookResult, OutputContext, RuntimeHooks } from "./sdk/hooks.js";

export { exitCodeFor, lintRoster } from "./engine.js";
export type { Decision, LintOptions, Report, Verdict } from "./engine.js";
export type { BeforeAfter, TokenEstimate } from "./tokens.js";
export { loadConfig } from "./config.js";
export type { RosterlintConfig } from "./config.js";
export { RosterlintError } from "./errors.js";
export { VERSION } from "./version.js";

export { adapters, loadRoster } from "./adapters/index.js";
export type { LoadOptions } from "./adapters/index.js";
export type { Adapter, AdapterOptions } from "./adapters/types.js";
export { buildRoster } from "./adapters/build.js";
export { createSafeFs } from "./util/safe-fs.js";
export type { SafeFs, SafeFsOptions } from "./util/safe-fs.js";

export { rules } from "./rules/index.js";
export type { Action, EntityRef, Finding, Rule, RuleContext, RuleFinding, RuleOptions, Severity } from "./rules/types.js";
export { FORMATS, render, renderJson, renderMarkdown, renderSarif, renderTerminal } from "./reporters/index.js";
export type { Format, RenderOptions } from "./reporters/index.js";

export { AgentSchema, InstructionFileSchema, PolicySchema, RosterSchema, RoutineSchema } from "./schema/roster.js";
export type {
  Agent,
  AgentSpec,
  InstructionFile,
  NormalizedRoster,
  Policy,
  RosterInput,
  Routine,
  RoutineSpec,
  Status,
} from "./schema/roster.js";
