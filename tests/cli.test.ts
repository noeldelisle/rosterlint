import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { rules } from "../src/index.js";
import { run } from "../src/run.js";
import { tempProject } from "./helpers.js";

const FLEET = "examples/bloated-fleet";

async function cli(...args: string[]) {
  let [stdout, stderr] = ["", ""];
  const code = await run(args, { stdout: (t) => (stdout += t), stderr: (t) => (stderr += t) });
  return { code, stdout, stderr };
}

describe("bloated-fleet", () => {
  it("triggers every rule across 12 agents", async () => {
    const { code, stdout } = await cli(FLEET, "--format", "json");
    const report = JSON.parse(stdout);
    expect(code).toBe(1);
    expect(report.summary.agents).toBe(12);
    expect([...new Set(report.findings.map((f: { ruleId: string }) => f.ruleId))].sort()).toEqual(rules.map((r) => r.id));
    for (const verdict of ["keep", "merge", "cut"]) expect(report.summary[verdict]).toBeGreaterThan(0);
  });
  it.each(["terminal", "md", "json"])("matches the %s snapshot", async (format) => {
    expect((await cli(FLEET, "--format", format, "--no-color")).stdout).toMatchSnapshot();
  });
  it("is quoted in the README exactly as it is printed", async () => {
    const { stdout } = await cli(FLEET, "--no-color");
    expect(readFileSync("README.md", "utf8")).toContain(`\`\`\`text\n${stdout}\`\`\`\n`);
  });
});

describe("flags and exit codes", () => {
  it("returns 0 for a clean roster, even in strict mode", async () => {
    const { code, stdout } = await cli("tests/fixtures/clean", "--strict", "--no-color");
    expect(code).toBe(0);
    expect(stdout).toContain("No problems found");
  });
  it("returns 2 for warnings in strict mode, from flag or config", async () => {
    const root = tempProject({ "roster.yaml": "agents: [{ id: a, triggers: x }]", "strict.json": '{"strict":true}' });
    expect((await cli(root)).code).toBe(0);
    expect((await cli(root, "--strict")).code).toBe(2);
    expect((await cli(root, "--config", `${root}/strict.json`)).code).toBe(2);
  });
  it("selects an adapter", async () => {
    const { stdout } = await cli("tests/fixtures/claude", "--adapter", "claude-code", "--format", "json");
    expect(JSON.parse(stdout).adapters).toEqual(["claude-code"]);
  });
  it.each([
    [["nowhere"], /path not found/],
    [[FLEET, "--format", "xml"], /Allowed choices/],
    [[FLEET, "--adapter", "nope"], /unknown adapter/],
    [[FLEET, "--config", "missing.json"], /cannot read config/],
    [[FLEET, "--wat"], /unknown option/],
  ])("returns 3 and explains %j", async (args, message) => {
    const { code, stdout, stderr } = await cli(...args);
    expect(code).toBe(3);
    expect(stdout).toBe("");
    expect(stderr).toMatch(message);
  });
  it("prints help and version with code 0", async () => {
    expect((await cli("--help")).stdout).toContain("Exit codes");
    expect(await cli("--version")).toMatchObject({ code: 0, stdout: "0.1.0\n" });
  });
});

// Needs a build; `npm test` makes one first.
describe("built package", () => {
  it("runs the bin and passes on the exit code", () => {
    const result = spawnSync(process.execPath, ["dist/cli.js", FLEET, "--format", "json"], { encoding: "utf8" });
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout).tool).toBe("rosterlint");
  });
  it("loads as CommonJS and ESM", async () => {
    const esm = "../dist/index.js";
    expect(createRequire(import.meta.url)("../dist/index.cjs").createRosterGuard).toBeTypeOf("function");
    expect((await import(esm)).createRosterGuard).toBeTypeOf("function");
  });
});
