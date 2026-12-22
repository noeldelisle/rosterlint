import { describe, expect, it, vi } from "vitest";
import { createRosterGuard, loadRoster, RosterGuardError, type GuardEvent, type GuardMode } from "../src/index.js";
import { agent, routine } from "./helpers.js";

const setup = (mode: GuardMode, extra = {}) => {
  const logger = vi.fn();
  const events: GuardEvent[] = [];
  const guard = createRosterGuard({ mode, logger, onEvent: (e) => events.push(e), ...extra });
  return { guard, logger, events };
};
const one = agent("one", { outputs: "#x" });
const two = agent("two", { outputs: "#x" });

describe("createRosterGuard", () => {
  it("observe: records silently and allows", () => {
    const { guard, logger, events } = setup("observe");
    guard.registerAgent(one);
    const decision = guard.registerAgent(two);
    expect(decision).toMatchObject({ allowed: true, blocking: true, findings: [{ ruleId: "RL001" }] });
    expect(logger).not.toHaveBeenCalled();
    expect(events).toMatchObject([{ type: "register-agent", id: "one" }, { id: "two", mode: "observe" }]);
    expect(guard.audit().summary.errors).toBe(1);
  });

  it("warn: logs and allows", () => {
    const { guard, logger } = setup("warn");
    guard.registerAgent(one);
    expect(guard.registerAgent(two).allowed).toBe(true);
    expect(logger).toHaveBeenCalledOnce();
    expect(logger.mock.calls[0][0]).toContain("RL001");
    expect(guard.roster().agents).toHaveLength(2);
  });

  it("enforce: throws on errors and leaves the roster unchanged", () => {
    const { guard, events } = setup("enforce");
    guard.registerAgent(one);
    expect(() => guard.registerAgent(two)).toThrow(RosterGuardError);
    expect(guard.roster().agents.map((a) => a.id)).toEqual(["one"]);
    expect(events.at(-1)?.decision.allowed).toBe(false);
    expect(guard.registerAgent(agent("three", { outputs: "#y" })).allowed).toBe(true);
    expect(() => guard.audit()).not.toThrow();
  });

  it("enforce: lets warnings through unless strict", () => {
    const bare = { id: "bare", triggers: ["x"] };
    expect(setup("enforce").guard.registerAgent(bare)).toMatchObject({ allowed: true, findings: [{ ruleId: "RL004" }] });
    expect(() => setup("enforce", { config: { strict: true } }).guard.registerAgent(bare)).toThrow(/RL004/);
  });

  it("enforce: checks routines and policies", () => {
    const { guard } = setup("enforce", { policies: ["Never push to main."] });
    expect(() => guard.registerAgent(agent("a", { rules: ["Push to main."] }))).toThrow(/RL006/);
    guard.registerRoutine(routine("r1", { schedule: "0 9 * * *", sources: "s" }));
    expect(() => guard.registerRoutine(routine("r2", { schedule: "0 9 * * *", sources: "s" }))).toThrow(/RL002/);
  });

  it("holds order-dependent findings back until audit", () => {
    const { guard } = setup("observe");
    expect(guard.registerRoutine({ id: "r", agent: "a", schedule: "daily" }).findings).toEqual([]);
    expect(guard.audit().findings.map((f) => f.ruleId).sort()).toEqual(["RL004", "RL005"]);
    expect(guard.registerAgent(agent("a", { triggers: [] })).findings).toEqual([]);
    expect(guard.audit().findings).toEqual([]);
  });

  it("enforce: audit throws if the starting roster is bad", async () => {
    const roster = await loadRoster("examples/bloated-fleet");
    expect(() => setup("enforce", { roster }).guard.audit()).toThrow(/roster blocked/);
  });

  it("rejects invalid specs, modes and config in every mode", () => {
    expect(() => setup("observe").guard.registerAgent({ id: "" })).toThrow(/invalid agent/);
    expect(() => createRosterGuard({ mode: "loud" as never })).toThrow(/unknown guard mode/);
    expect(() => createRosterGuard({ config: { nope: 1 } as never })).toThrow(/nope/);
  });

  it("hands out copies of the roster", () => {
    const { guard } = setup("observe");
    guard.registerAgent(one);
    guard.roster().agents.length = 0;
    expect(guard.roster().agents).toHaveLength(1);
  });
});
