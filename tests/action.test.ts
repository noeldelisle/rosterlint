import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseYaml } from "../src/util/parse.js";
import { tempProject } from "./helpers.js";

const FLEET = resolve("examples/bloated-fleet");
const action = parseYaml(readFileSync("action.yml", "utf8"), "action.yml") as {
  inputs: Record<string, { default: string }>;
  outputs: Record<string, { value: string }>;
  runs: { using: string; steps: { id?: string; env?: Record<string, string> }[] };
};

/** Runs the script the way action.yml does. Needs a build; `npm test` makes one first. */
async function runAction(inputs: Record<string, string>) {
  const cwd = mkdtempSync(join(tmpdir(), "rosterlint-action-"));
  const output = join(cwd, "output");
  const given = { ...Object.fromEntries(Object.entries(action.inputs).map(([k, v]) => [k, v.default])), ...inputs };
  const env = Object.fromEntries(Object.entries(given).map(([k, v]) => [`INPUT_${k.toUpperCase().replaceAll("-", "_")}`, v]));
  const { code, stdout } = await new Promise<{ code: number; stdout: string }>((done) =>
    execFile("bash", [resolve("scripts/action.sh")], { cwd, env: { ...process.env, ...env, GITHUB_OUTPUT: output } }, (error, stdout) =>
      done({ code: error ? Number(error.code) : 0, stdout }),
    ),
  );
  const lines = existsSync(output) ? readFileSync(output, "utf8").trim().split("\n") : [];
  return { cwd, code, stdout, outputs: Object.fromEntries(lines.map((l) => l.split(/=(.*)/s).slice(0, 2))) };
}

describe("action.yml", () => {
  it("is a composite action whose inputs and outputs match the script", async () => {
    expect(action.runs.using).toBe("composite");
    expect(Object.keys(action.inputs)).toEqual(["path", "format", "fail-on", "sarif-file", "upload-sarif"]);
    const { env } = action.runs.steps.find((s) => s.id === "lint")!;
    expect(Object.values(env!)).toEqual(Object.keys(action.inputs).map((name) => `\${{ inputs.${name} }}`));
    const { outputs } = await runAction({ path: resolve("tests/fixtures/clean") });
    expect(Object.keys(outputs).sort()).toEqual(Object.keys(action.outputs).sort());
    for (const [name, { value }] of Object.entries(action.outputs)) expect(value).toBe(`\${{ steps.lint.outputs.${name} }}`);
  });
  it("passes on counts and exit code, and leaves failing the job to the last step", async () => {
    const { code, stdout, outputs, cwd } = await runAction({ path: FLEET, "sarif-file": "out/report.sarif" });
    expect(code).toBe(0);
    expect(stdout).toContain("KEEP (11)");
    expect(outputs).toMatchObject({ "exit-code": "1", "sarif-file": "out/report.sarif" });
    const { results } = JSON.parse(readFileSync(join(cwd, "out/report.sarif"), "utf8")).runs[0];
    expect(outputs.findings).toBe(String(results.length));
    expect(Number(outputs.errors) + Number(outputs.warnings)).toBe(results.length);
  });
  it("counts warnings as failures only with fail-on: warning", async () => {
    const path = tempProject({ "roster.yaml": "agents: [{ id: a, triggers: x }]" });
    const [error, warning] = await Promise.all([runAction({ path }), runAction({ path, "fail-on": "warning" })]);
    expect([error.outputs["exit-code"], warning.outputs["exit-code"]]).toEqual(["0", "2"]);
    expect(error.outputs["sarif-file"]).toBe("");
  });
  it("writes rosterlint.sarif if an upload needs it", async () => {
    const { outputs, cwd } = await runAction({ path: FLEET, "upload-sarif": "true" });
    expect(outputs["sarif-file"]).toBe("rosterlint.sarif");
    expect(existsSync(join(cwd, "rosterlint.sarif"))).toBe(true);
  });
  it("keeps the runner from reading the report as workflow commands", async () => {
    const { stdout } = await runAction({ path: FLEET });
    const token = /^::stop-commands::(\S+)$/m.exec(stdout)?.[1];
    expect(stdout.indexOf(`\n::${token}::\n`)).toBeGreaterThan(stdout.indexOf("KEEP"));
  });
  it.each([
    [{ path: "nowhere" }, "could not lint nowhere"],
    [{ path: FLEET, format: "xml" }, "could not write a xml report"],
    [{ path: FLEET, "fail-on": "warn" }, "fail-on must be"],
    [{ path: FLEET, "upload-sarif": "yes" }, "upload-sarif must be"],
    [{ path: "--help" }, "could not lint --help"],
  ])("fails clearly for %j", async (inputs, message) => {
    const { code, stdout, outputs } = await runAction(inputs as Record<string, string>);
    expect(code).toBe(3);
    expect(stdout).toContain(`::error title=rosterlint::${message}`);
    expect(outputs).toEqual({});
  });
});
