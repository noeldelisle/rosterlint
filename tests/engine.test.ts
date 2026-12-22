import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exitCodeFor, lintRoster, loadConfig, renderJson, renderMarkdown, renderTerminal, rules, VERSION } from "../src/index.js";
import { agent, routine, tempProject } from "./helpers.js";

describe("verdicts", () => {
  it("keeps the best-specified member of a merge group", () => {
    const { verdicts } = lintRoster({ agents: [{ id: "bare", triggers: "x", outputs: "#x" }, agent("full", { outputs: "#x" })] });
    expect(verdicts).toMatchObject([
      { id: "bare", verdict: "merge", mergeInto: "full" },
      { id: "full", verdict: "keep", absorbs: ["bare"] },
    ]);
  });
  it("never merges into something it cuts", () => {
    const { verdicts } = lintRoster({
      agents: [agent("dead", { triggers: [], outputs: "#x", description: "d" }), agent("live", { outputs: "#x" })],
    });
    expect(verdicts.map((v) => v.verdict)).toEqual(["cut", "keep"]);
  });
});

describe("exit codes and levels", () => {
  const warned = { agents: [{ id: "a", triggers: "x" }] };
  it("maps severity and strictness to codes", () => {
    expect(exitCodeFor(lintRoster({ agents: [agent("a")] }), true)).toBe(0);
    expect(exitCodeFor(lintRoster(warned))).toBe(0);
    expect(exitCodeFor(lintRoster(warned), true)).toBe(2);
    expect(exitCodeFor(lintRoster({ agents: [agent("a"), agent("a")] }), true)).toBe(1);
  });
  it("lets config change a rule's level by short or long id", () => {
    expect(exitCodeFor(lintRoster(warned, { config: { rules: { RL004: "error" } } }))).toBe(1);
    const long = { rules: { "RL004-missing-owner": "off" } } as never;
    expect(lintRoster(warned, { config: long }).findings).toEqual([]);
  });
  it("rejects unknown rules and options", () => {
    expect(() => lintRoster({}, { config: { rules: { RL999: "off" } } as never })).toThrow(/RL999/);
    expect(() => lintRoster({}, { config: { rules: { RL003: { minutes: 1 } } } as never })).toThrow(/RL003/);
  });
  it("runs extra rules", () => {
    const extra = { ...rules[0], id: "X001", check: () => [{ message: "m", entities: [], action: "fix" as const, suggestion: "s" }] };
    expect(lintRoster({}, { extraRules: [extra] }).findings).toMatchObject([{ ruleId: "X001" }]);
  });
});

describe("reports", () => {
  const key = `sk-ant-${"a1".repeat(12)}`;
  const report = lintRoster({
    policies: [{ id: "p", text: `Never post with ${key}.` }],
    agents: [agent("a|<b>\u001b[31m", { triggers: ["cron: */5 * * * *"], rules: [`Post with ${key}.`] })],
    routines: [routine("odd", { schedule: "whenever" })],
  });
  it.each([
    ["terminal", (r: typeof report) => renderTerminal(r, { color: false })],
    ["markdown", renderMarkdown],
    ["json", renderJson],
  ])("%s output has no secrets or control characters", (_, renderer) => {
    const text = renderer(report);
    expect(text).toContain("REDACTED");
    expect(text).not.toContain(key);
    expect(text).not.toContain("\u001b");
  });
  it("escapes markdown tables", () => expect(renderMarkdown(report)).toContain("a\\|&lt;b>"));
  it("notes schedules it cannot read", () => expect(report.diagnostics.join()).toContain('"whenever" not understood'));
});

describe("config files", () => {
  it("discovers defaults and reports bad files", async () => {
    const root = tempProject({ "rosterlint.config.yaml": "strict: true\nrules: { RL003: off }\n", "bad.json": '{"nope":1}' });
    expect(await loadConfig(root)).toMatchObject({ strict: true, rules: { RL003: "off" } });
    await expect(loadConfig(root, `${root}/bad.json`)).rejects.toThrow(/nope/);
    await expect(loadConfig(root, `${root}/missing.json`)).rejects.toThrow(/cannot read/);
  });
});

it("reports the package version", () => {
  expect(VERSION).toBe(JSON.parse(readFileSync("package.json", "utf8")).version);
});
