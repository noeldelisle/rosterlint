import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lintRoster, loadRoster, renderSarif, rules, VERSION } from "../src/index.js";
import { run } from "../src/run.js";
import { agent, tempProject } from "./helpers.js";

async function sarif(...args: string[]) {
  let stdout = "";
  const code = await run([...args, "--format", "sarif"], { stdout: (t) => (stdout += t), stderr: () => {} });
  return { code, log: JSON.parse(stdout) };
}

describe("sarif for the example fleet", async () => {
  const { code, log } = await sarif("examples/bloated-fleet");
  const report = lintRoster(await loadRoster("examples/bloated-fleet"));
  const [{ tool, results, invocations }] = log.runs;

  it("has the envelope and tool that code scanning needs", () => {
    expect(code).toBe(1);
    expect(log.$schema).toBe("https://json.schemastore.org/sarif-2.1.0.json");
    expect(log.version).toBe("2.1.0");
    expect(log.runs).toHaveLength(1);
    expect(tool.driver).toMatchObject({
      name: "rosterlint",
      version: VERSION,
      informationUri: "https://github.com/noeldelisle/rosterlint",
    });
    expect(invocations).toMatchObject([{ executionSuccessful: true }]);
  });
  it("describes every rule", () => {
    expect(tool.driver.rules.map((r: { id: string }) => r.id)).toEqual(rules.map((r) => r.id));
    for (const rule of tool.driver.rules) {
      expect(rule).toMatchObject({
        id: expect.stringMatching(/^RL\d{3}$/),
        shortDescription: { text: expect.stringMatching(/\S/) },
        fullDescription: { text: expect.stringMatching(/\S/) },
        help: { text: expect.stringMatching(/\S/) },
        defaultConfiguration: { level: expect.stringMatching(/^(error|warning)$/) },
      });
    }
  });
  it("has one located result per finding, with levels mapped from severity", () => {
    expect(results).toHaveLength(report.findings.length);
    for (const [i, result] of results.entries()) {
      const finding = report.findings[i];
      expect(result.ruleId).toBe(finding.ruleId);
      expect(tool.driver.rules[result.ruleIndex].id).toBe(finding.ruleId);
      expect(result.level).toBe(finding.severity === "error" ? "error" : "warning");
      expect(result.message.text).toContain(finding.message);
      expect(result.message.text).toContain(`Fix: ${finding.suggestion}`);
      expect(result.locations).toHaveLength(1);
      const { artifactLocation, region } = result.locations[0].physicalLocation;
      expect(artifactLocation.uri).toMatch(/^examples\/bloated-fleet\/[^/]/);
      expect(region.startLine).toBeGreaterThan(0);
    }
  });
  it("points at the agent and not at the policy it breaks", () => {
    const conflict = results.find((r: { message: { text: string } }) => r.message.text.includes('"release-captain"'));
    expect(conflict.locations[0].physicalLocation).toEqual({
      artifactLocation: { uri: "examples/bloated-fleet/AGENTS.md" },
      region: { startLine: 20 },
    });
    expect(conflict.relatedLocations).toMatchObject([{ id: 0, message: { text: 'policy "branches"' } }]);
  });
});

describe("sarif details", () => {
  it("is valid with no findings", async () => {
    const { code, log } = await sarif("tests/fixtures/clean");
    expect(code).toBe(0);
    expect(log.runs[0].results).toEqual([]);
    expect(log.runs[0].tool.driver.rules).not.toEqual([]);
  });
  it("omits what it does not know", () => {
    const log = JSON.parse(renderSarif(lintRoster({ agents: [{ id: "a", source: "x.yaml", triggers: "x" }, { id: "b", triggers: "x" }] })));
    expect(log.runs[0].results.map((r: { locations: unknown }) => r.locations)).toEqual([
      [{ physicalLocation: { artifactLocation: { uri: "x.yaml" } } }],
      [],
    ]);
  });
  it("encodes paths, and drops a root outside the working directory", async () => {
    const outside = await sarif(tempProject({ ".claude/agents/a b#1.md": "---\nname: a\n---\nx" }));
    expect(outside.log.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri).toBe(".claude/agents/a%20b%231.md");
    const inside = mkdtempSync("tests/tmp-");
    try {
      writeFileSync(join(inside, "roster.yaml"), "agents: [{ id: a, triggers: x }]");
      const { log } = await sarif(join(process.cwd(), inside));
      expect(log.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri).toBe(`${inside}/roster.yaml`);
    } finally {
      rmSync(inside, { recursive: true });
    }
  });
  it("reports symlinked instruction files at their target", async () => {
    const root = tempProject({ "docs/rules.md": "x".repeat(40000), "README.md": "" });
    symlinkSync("docs/rules.md", join(root, "AGENTS.md"));
    const { log } = await sarif(root);
    expect(log.runs[0].results[0].locations[0].physicalLocation.artifactLocation.uri).toBe("docs/rules.md");
  });
  it("includes extra rules, and keeps links and secrets out of messages", () => {
    const secret = `ghp_${"a".repeat(36)}`;
    const extra = {
      ...rules[0], id: "X001", name: "extra",
      check: () => [{ message: `[click](https://evil.example) ${secret}`, entities: [], action: "fix" as const, suggestion: "s" }],
    };
    const text = renderSarif(lintRoster({ agents: [agent("a")] }, { extraRules: [extra] }));
    const [{ tool, results }] = JSON.parse(text).runs;
    expect(tool.driver.rules[results[0].ruleIndex].id).toBe("X001");
    expect(results[0].message.text).not.toContain("](");
    expect(text).not.toContain(secret);
  });
});

describe("line numbers", () => {
  it("finds entries in YAML, flow YAML and JSON", async () => {
    const lines = async (files: Record<string, string>) => {
      const roster = await loadRoster(tempProject(files), { adapter: Object.keys(files)[0] === "AGENTS.md" ? "agents-md" : "generic-yaml" });
      return [...roster.policies, ...roster.agents, ...roster.routines].map((e) => e.line);
    };
    const yaml = "policies:\n  - Be kind.\nagents:\n  - id: a\n  - name: B\n    id: \"b\" # note\n  - id: a\nroutines:\n  - id: a\n";
    expect(await lines({ "roster.yaml": yaml })).toEqual([2, 4, 6, 7, 9]);
    expect(await lines({ "roster.yaml": "routines: [{ id: r }]\nagents: [{ id: a }, { id: a-b }]\n" })).toEqual([2, 2, 1]);
    expect(await lines({ "roster.json": '{\n  "agents": [\n    {"id": "a"},\n    {"id": "b"}\n  ]\n}' })).toEqual([3, 4]);
    expect(await lines({ "AGENTS.md": "Be kind.\n\n## Agents\n\n### A\n\nx\n", "routines/r.yaml": "- id: x\n- id: y\n" })).toEqual([1, 5, 1, 2]);
  });
  it("ignores a line given in the file", async () => {
    const { agents } = await loadRoster(tempProject({ "roster.yaml": "\nagents:\n  - id: a\n    line: 99\n" }));
    expect(agents[0].line).toBe(3);
  });
});
