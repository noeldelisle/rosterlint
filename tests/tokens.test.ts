import { describe, expect, it } from "vitest";
import { lintRoster, renderMarkdown, renderTerminal } from "../src/index.js";
import { agent, routine } from "./helpers.js";

const prompt = (tokens: number) => "x".repeat(tokens * 4);

describe("token estimate", () => {
  it("counts definitions at four characters per token, and drops merged and cut ones", () => {
    const { tokens } = lintRoster({
      agents: [
        agent("full", { instructions: prompt(100), outputs: "#x" }),
        agent("copy", { instructions: prompt(60), outputs: "#x", owner: undefined }),
        agent("idle", { instructions: prompt(40), triggers: [] }),
      ],
    });
    expect(tokens.definitions).toEqual({ before: 200, after: 100 });
  });
  it("does not count a description twice if it opens the prompt", () => {
    const { tokens } = lintRoster({ agents: [agent("a", { description: prompt(10), instructions: prompt(10) })] });
    expect(tokens.definitions.before).toBe(10);
  });
  it("multiplies by runs a month, and slows polling to the RL003 minimum", () => {
    const roster = {
      agents: [agent("a", { instructions: prompt(100) })],
      routines: [routine("r", { agent: "a", schedule: "every 30m" })],
    };
    // 48 runs a day for 30 days, then 12 a day.
    expect(lintRoster(roster).tokens.scheduledPerMonth).toEqual({ before: 144000, after: 36000 });
    expect(lintRoster(roster, { config: { rules: { RL003: "off" } } }).tokens.scheduledPerMonth.after).toBe(144000);
  });
  it("charges the surviving agent for the routines it takes over", () => {
    const { tokens } = lintRoster({
      agents: [agent("big", { instructions: prompt(100), outputs: "#x" }), { id: "small", instructions: prompt(10), triggers: "x", outputs: "#x" }],
      routines: [routine("r", { agent: "small", schedule: "0 9 * * *" })],
    });
    expect(tokens.scheduledPerMonth).toEqual({ before: 300, after: 3000 });
  });
  it("counts weekdays, days of the month, months and scheduled triggers, but not events or paused work", () => {
    const monthly = (schedule: string, extra = {}) =>
      lintRoster({ agents: [agent("a", { instructions: prompt(7), triggers: [schedule], ...extra })] }).tokens.scheduledPerMonth.before;
    expect(monthly("0 9 * * 1")).toBe(30);
    expect(monthly("0 9 1 * *")).toBe(7);
    expect(monthly("0 9 1 1 *")).toBe(1);
    expect(monthly("event: x")).toBe(0);
    expect(monthly("0 9 * * *", { status: "paused" })).toBe(0);
  });
  it("is printed only if there is something to save", () => {
    const saving = lintRoster({ agents: [agent("a", { instructions: prompt(3000) }), agent("idle", { instructions: prompt(1000), triggers: [] })] });
    expect(renderTerminal(saving, { color: false })).toMatch(/definitions {2}4,000 → 3,000 {2}-25%/);
    expect(renderMarkdown(saving)).toContain("| definitions | 4,000 | 3,000 | -25% |");
    const none = lintRoster({ agents: [agent("a", { instructions: "x" })] });
    expect(renderTerminal(none, { color: false }) + renderMarkdown(none)).not.toMatch(/tokens/i);
  });
});
