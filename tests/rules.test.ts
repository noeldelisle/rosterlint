import { describe, expect, it } from "vitest";
import { agent, check, governed, routine } from "./helpers.js";

const ids = (f: { entities: { id: string }[] }) => f.entities.map((e) => e.id);

describe("RL001 role-overlap", () => {
  it("flags similar descriptions", () => {
    const agents = [
      agent("a", { description: "Reviews pull requests for security bugs" }),
      agent("b", { description: "Security bug reviewer of pull requests" }),
    ];
    expect(check("RL001", { agents })).toMatchObject([{ severity: "error", action: "merge" }]);
  });
  it("flags shared outputs after normalizing them, unless allowed", () => {
    const agents = [agent("a", { outputs: ["https://github.com/Acme/Web/"] }), agent("b", { outputs: "acme/web" })];
    expect(check("RL001", { agents })).toHaveLength(1);
    expect(check("RL001", { agents }, { rules: { RL001: { allowSharedOutputs: ["acme/web"] } } })).toEqual([]);
  });
  it("sees outputs that come from an agent's routines", () => {
    const agents = [agent("a", { outputs: "#x" }), agent("b")];
    expect(check("RL001", { agents, routines: [routine("r", { agent: "b", outputs: "#x" })] })).toHaveLength(1);
  });
  it("groups a chain into one finding", () => {
    const agents = [agent("a", { outputs: "x" }), agent("b", { outputs: "x, y" }), agent("c", { outputs: "y" })];
    expect(check("RL001", { agents }).map(ids)).toEqual([["a", "b", "c"]]);
  });
  it("flags duplicate ids", () => {
    expect(check("RL001", { agents: [agent("a"), agent("a")] })).toHaveLength(1);
  });
  it("ignores distinct roles and inactive agents", () => {
    const agents = [
      agent("a", { description: "Reviews frontend accessibility and layout", outputs: "x" }),
      agent("b", { description: "Reviews database migrations and indexes" }),
      agent("c", { outputs: "x", status: "disabled" }),
    ];
    expect(check("RL001", { agents })).toEqual([]);
  });
});

describe("RL002 duplicate-schedule", () => {
  const pair = (a: string, b: string, extra = {}) => ({
    routines: [
      routine("a", { schedule: a, sources: "feed", ...extra }),
      routine("b", { schedule: b, sources: "feed", ...extra }),
    ],
  });
  it("flags the same source inside the window only", () => {
    expect(check("RL002", pair("0 9 * * *", "30 9 * * *"))).toHaveLength(1);
    expect(check("RL002", pair("0 9 * * *", "0 15 * * *"))).toEqual([]);
    expect(check("RL002", pair("0 9 * * *", "0 15 * * *"), { rules: { RL002: { windowMinutes: 360 } } })).toHaveLength(1);
  });
  it("respects weekdays and wraps around the week", () => {
    expect(check("RL002", pair("0 9 * * 1", "0 9 * * 2"))).toEqual([]);
    expect(check("RL002", pair("50 23 * * 6", "10 0 * * 0"))).toHaveLength(1);
    expect(check("RL002", pair("0 9 1 * *", "0 9 15 * *"))).toEqual([]);
  });
  it("flags duplicate digests from different sources", () => {
    const routines = [
      routine("a", { description: "Morning digest", schedule: "0 9 * * *", sources: "x", outputs: "#eng" }),
      routine("b", { description: "Daily summary", schedule: "daily at 9am", sources: "y", outputs: "#eng" }),
    ];
    expect(check("RL002", { routines })).toHaveLength(1);
  });
  it("flags the same event, and ignores unrelated or paused routines", () => {
    const event = { sources: "feed", trigger: "issue.opened" };
    expect(check("RL002", { routines: [routine("a", event), routine("b", event)] })).toHaveLength(1);
    expect(check("RL002", pair("0 9 * * *", "0 9 * * *", { status: "paused" }))).toEqual([]);
    const routines = [
      routine("a", { schedule: "0 9 * * *", sources: "x" }),
      routine("b", { schedule: "0 9 * * *", sources: "y" }),
    ];
    expect(check("RL002", { routines })).toEqual([]);
  });
  it("stays fast on dense schedules", () => {
    const routines = Array.from({ length: 30 }, (_, i) => routine(`r${i}`, { schedule: "* * * * *", sources: `s${i}` }));
    const start = performance.now();
    check("RL002", { routines });
    expect(performance.now() - start).toBeLessThan(3000);
  });
});

describe("RL003 polling-bloat", () => {
  const poll = (schedule: string, config = {}) => check("RL003", { routines: [routine("r", { schedule })] }, config);
  it.each(["*/5 * * * *", "every 15m", "hourly", "*/15 9-17 * * 1-5", "119 minutes", "*/30 * * * * *"])("flags %s", (s) => {
    expect(poll(s)).toMatchObject([{ severity: "warn" }]);
  });
  it.each(["every 2h", "0 */2 * * *", "0 9,10 * * *", "daily", "weekdays at 09:00", "gibberish"])("accepts %s", (s) => {
    expect(poll(s)).toEqual([]);
  });
  it("covers agent triggers, thresholds and the allow list", () => {
    expect(check("RL003", { agents: [agent("a", { triggers: ["cron: */5 * * * *"] })] })).toHaveLength(1);
    expect(poll("every 15m", { rules: { RL003: { minIntervalMinutes: 10 } } })).toEqual([]);
    expect(poll("every 15m", { rules: { RL003: { allow: ["r"] } } })).toEqual([]);
  });
});

describe("RL004 missing-owner", () => {
  it("lists every missing field and treats placeholders as missing", () => {
    const [finding] = check("RL004", { agents: [{ id: "a", owner: "TBD", approval: "none" }] });
    expect(finding.message).toContain("owner, escalation target, approval boundary");
  });
  it("lets routines inherit from their agent", () => {
    const routines = [{ id: "r", agent: "a" }, { id: "s" }];
    expect(check("RL004", { agents: [agent("a")], routines }).map(ids)).toEqual([["s"]]);
  });
  it("honors the required fields", () => {
    const config = { rules: { RL004: { require: ["owner" as const] } } };
    expect(check("RL004", { agents: [{ id: "a", owner: "@x" }] }, config)).toEqual([]);
  });
});

describe("RL005 dead-or-stale", () => {
  it("flags paused routines that are referenced by list or by name", () => {
    const routines = [routine("nightly-export", { status: "paused" })];
    expect(check("RL005", { agents: [agent("a", { routines: "nightly-export" })], routines })).toMatchObject([{ action: "cut" }]);
    expect(check("RL005", { agents: [agent("a", { instructions: "Read the nightly-export output." })], routines })).toHaveLength(1);
    expect(check("RL005", { agents: [agent("a", { instructions: "The nightly-export job is paused." })], routines })).toEqual([]);
    expect(check("RL005", { agents: [agent("a")], routines })).toEqual([]);
  });
  it("flags routines whose agent is missing or off", () => {
    expect(check("RL005", { routines: [routine("r", { agent: "ghost" })] })).toHaveLength(1);
    expect(check("RL005", { agents: [agent("a", { status: "disabled" })], routines: [routine("r", { agent: "a" })] })).toHaveLength(1);
  });
  it.each([
    ["active", "Paused until March."],
    ["active", "Tracks mentions. This bot is currently disabled."],
    ["active", "[DEPRECATED] Old reviewer."],
    ["paused", "Currently active and posting."],
    ["paused", "Runs every morning."],
  ] as const)("flags status %s with %j", (status, description) => {
    expect(check("RL005", { agents: [agent("a", { status, description })] })).toMatchObject([{ action: "fix" }]);
  });
  it.each(["Removes deprecated APIs.", "Finds flags that are disabled.", "Reports paused campaigns."])("accepts %j", (description) => {
    expect(check("RL005", { agents: [agent("a", { description })] })).toEqual([]);
  });
  it("flags agents with nothing to do", () => {
    expect(check("RL005", { agents: [{ id: "a", ...governed }] })).toMatchObject([{ action: "cut" }]);
    expect(check("RL005", { agents: [{ id: "a", ...governed }], routines: [routine("r", { agent: "a" })] })).toEqual([]);
  });
});

describe("RL006 rule-conflict", () => {
  const against = (policy: string, rule: string) =>
    check("RL006", { policies: [{ id: "p", text: policy }], agents: [agent("a", { rules: [rule] })] }).length;

  it.each([
    ["Agents must never auto-post.", "Auto-post the digest every morning."],
    ["Never post without approval.", "Publish results automatically."],
    ["Never push to main.", "You may push to main."],
    ["Do not merge pull requests.", "Merge green pull requests."],
    ["Deploys require approval.", "Deploy without waiting for approval."],
    ["Never use tabs for indentation.", "Always use tabs for indentation."],
  ])("%j conflicts with %j", (policy, rule) => expect(against(policy, rule)).toBe(1));

  it.each([
    ["Never auto-post.", "Post the digest after a human approves it."],
    ["Never post without approval.", "Never post without approval."],
    ["Never delete production data.", "Delete stale branches."],
    ["Never push to main.", "Never force-push."],
    ["Always write tests.", "Never skip code review."],
    ["Never auto-post.", "Write a blog post draft."],
  ])("%j is compatible with %j", (policy, rule) => expect(against(policy, rule)).toBe(0));

  it("compares agents with each other only on a shared target", () => {
    const pair = (a: string, b: string) => ({ agents: [agent("a", { rules: [a] }), agent("b", { rules: [b] })] });
    expect(check("RL006", pair("Never deploy to production.", "Deploy to production on Fridays."))).toHaveLength(1);
    expect(check("RL006", pair("Never deploy.", "Deploy to staging."))).toEqual([]);
  });
  it("finds an agent that contradicts itself, one clause at a time", () => {
    const agents = [agent("a", { instructions: "Always merge hotfixes; never merge hotfixes." })];
    expect(check("RL006", { agents })[0].message).toContain("contradicts itself");
  });
});
