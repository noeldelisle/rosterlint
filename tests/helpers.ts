import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { lintRoster, type AgentSpec, type RosterInput, type RosterlintConfig, type RoutineSpec } from "../src/index.js";

export const governed = { owner: "@o", escalation: "#e", approval: "asks first" };

export const agent = (id: string, extra: Partial<AgentSpec> = {}): AgentSpec => ({
  id,
  triggers: ["on-demand"],
  ...governed,
  ...extra,
});

export const routine = (id: string, extra: Partial<RoutineSpec> = {}): RoutineSpec => ({ id, ...governed, ...extra });

/** Findings of one rule. */
export function check(ruleId: string, roster: RosterInput, config?: RosterlintConfig) {
  return lintRoster(roster, { config }).findings.filter((f) => f.ruleId === ruleId);
}

export function tempProject(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "rosterlint-"));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}
