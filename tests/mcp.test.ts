import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adapters, renderJson, rules, VERSION } from "../src/index.js";
import { auditPath } from "../src/audit.js";
import { runMcpServer } from "../src/mcp/server.js";
import { run } from "../src/run.js";
import { tempProject } from "./helpers.js";

const CLI = resolve("dist/cli.js");
const FLEET = resolve("examples/bloated-fleet");
const CLEAN = resolve("tests/fixtures/clean");

/** Sends raw lines to an in-process server and returns its replies. */
async function talk(...lines: (string | object)[]): Promise<any[]> {
  const input = new PassThrough();
  const output = new PassThrough();
  const done = runMcpServer({ input, output });
  for (const line of lines) input.write(`${typeof line === "string" ? line : JSON.stringify(line)}\n`);
  input.end();
  await done;
  const text = output.read()?.toString() ?? "";
  return text.split("\n").filter(Boolean).map((line: string) => JSON.parse(line));
}

const request = (method: string, params?: unknown) => ({ jsonrpc: "2.0", id: 1, method, params });

async function call(name: string, args?: unknown) {
  const [reply] = await talk(request("tools/call", { name, arguments: args }));
  return reply.result;
}

// Needs a build; `npm test` makes one first.
describe("built CLI with the official MCP client", () => {
  let client: Client;
  beforeAll(async () => {
    client = new Client({ name: "test-agent", version: "1.0.0" });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [CLI, "mcp"] }));
  });
  afterAll(() => client.close());

  it("introduces itself and offers tools only", () => {
    expect(client.getServerVersion()).toMatchObject({ name: "rosterlint", version: VERSION });
    expect(client.getServerCapabilities()).toEqual({ tools: {} });
  });
  it("lists two read-only tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(["rosterlint_audit", "rosterlint_list_rules"]);
    expect(tools[0]!.inputSchema).toMatchObject({ type: "object", required: ["path"] });
    for (const { annotations } of tools) expect(annotations).toEqual({ readOnlyHint: true, openWorldHint: false });
  });
  it("audits a roster with the same report as the CLI", async () => {
    const result = (await client.callTool({ name: "rosterlint_audit", arguments: { path: FLEET } })) as any;
    expect(result.isError).toBeUndefined();
    expect(JSON.parse(result.content[0].text)).toEqual(result.structuredContent);
    const { passed, omitted, ...report } = result.structuredContent;
    const cli = spawnSync(process.execPath, [CLI, FLEET, "--format", "json"], { encoding: "utf8" });
    expect(report).toEqual(JSON.parse(cli.stdout));
    expect({ passed, omitted }).toEqual({ passed: false, omitted: { findings: 0, verdicts: 0, diagnostics: 0 } });
  });
  it("lists rules and adapters", async () => {
    const { structuredContent } = (await client.callTool({ name: "rosterlint_list_rules" })) as any;
    expect(structuredContent.rules.map((r: any) => r.id)).toEqual(rules.map((r) => r.id));
    expect(structuredContent.rules[0]).toEqual({
      id: "RL001",
      name: "role-overlap",
      severity: "error",
      description: rules[0]!.description,
    });
    expect(structuredContent.adapters).toEqual(adapters.map((a) => a.id));
  });
});

describe("protocol", () => {
  it.each([
    ["2024-11-05", "2024-11-05"],
    ["1999-01-01", "2025-11-25"],
    [undefined, "2025-11-25"],
  ])("answers protocol version %s with %s", async (protocolVersion, expected) => {
    const [{ result }] = await talk(request("initialize", { protocolVersion }));
    expect(result.protocolVersion).toBe(expected);
  });
  it("handles malformed input without dying", async () => {
    const replies = await talk(
      "not json",
      "[]",
      "null",
      { jsonrpc: "2.0", method: "notifications/initialized" },
      request("nope"),
      request("tools/call", { name: "nope" }),
      request("tools/call", null),
      "",
      request("ping"),
    );
    expect(replies.map((r) => r.error?.code ?? r.result)).toEqual([-32700, -32600, -32600, -32601, -32602, -32602, {}]);
  });
});

describe("rosterlint_audit", () => {
  it("honors strict, from the argument or the roster's config", async () => {
    const files = { "roster.yaml": "agents: [{ id: a, triggers: x }]" };
    const path = tempProject(files);
    const strict = tempProject({ ...files, "rosterlint.config.json": '{"strict":true}' });
    const passed = async (args: object) => (await call("rosterlint_audit", args)).structuredContent.passed;
    expect(await passed({ path })).toBe(true);
    expect(await passed({ path, strict: true })).toBe(false);
    expect(await passed({ path: strict })).toBe(false);
    expect(await passed({ path: strict, strict: false })).toBe(true);
  });
  it("selects an adapter", async () => {
    const path = resolve("tests/fixtures/claude");
    const { structuredContent } = await call("rosterlint_audit", { path, adapter: "claude-code" });
    expect(structuredContent.adapters).toEqual(["claude-code"]);
  });
  it.each([
    [undefined, /path/],
    [{ path: "" }, /path/],
    [{ path: 7 }, /path/],
    [{ path: CLEAN, adapter: "nope" }, /adapter/],
    [{ path: CLEAN, config: ".env" }, /config/],
    [{ path: "/no/such/roster" }, /path not found/],
    [{ path: resolve("package.json") }, /not a roster file/],
  ])("explains bad arguments to the model: %j", async (args, message) => {
    const result = await call("rosterlint_audit", args);
    expect(result.isError).toBe(true);
    expect(result.content[0].text).toMatch(message);
  });
  it("writes nothing to the roster", async () => {
    const path = tempProject({ "roster.yaml": "agents: [{ id: a }]" });
    await call("rosterlint_audit", { path });
    expect(readdirSync(path)).toEqual(["roster.yaml"]);
  });
});

describe("secrets", () => {
  const key = `sk-ant-${"a1".repeat(12)}`;
  it("masks credentials in reports and errors", async () => {
    const path = tempProject({
      "roster.yaml": `policies: ["Never post with ${key}."]\nagents: [{ id: a, triggers: x, rules: ["Post with ${key}."] }]`,
    });
    for (const args of [{ path }, { path: `/no/such/${key}` }, { path, [key]: 1 }]) {
      const text = JSON.stringify(await call("rosterlint_audit", args));
      expect(text).toContain("REDACTED");
      expect(text).not.toContain(key);
    }
    const [{ error }] = await talk(request("tools/call", { name: key }));
    expect(error.message).toBe("Unknown tool: [REDACTED]");
  });
  it.each([".env", "secrets.yaml"])("does not open %s through a link", async (secret) => {
    const files = { "roster.yaml": "agents: [{ id: a, triggers: x }]", [secret]: "PRIVATE_NAME: private-value" };
    for (const [link, message] of [
      ["rosterlint.config.yaml", /links to a protected file/],
      [".rosterlintignore", /skipped .rosterlintignore: protected file name/],
      ["AGENTS.md", /"passed":true/],
    ] as const) {
      const path = tempProject(files);
      symlinkSync(join(path, secret), join(path, link));
      const result = await call("rosterlint_audit", { path });
      const text = result.content[0].text;
      expect(text).toMatch(message);
      expect(text).not.toMatch(/PRIVATE_NAME|private-value/);
    }
  });
});

describe("result size", () => {
  // Just under the 1 MiB that rosterlint reads from one file.
  const long = "word ".repeat(200);
  const huge = (name: (i: number) => string) =>
    tempProject({
      "roster.json": JSON.stringify({
        agents: Array.from({ length: 400 }, (_, i) => ({
          id: name(i),
          description: `${long}${i}`,
          outputs: [`#channel-${i % 20}`],
          [`unknown-${i}`]: 1,
        })),
      }),
    });

  it.each([
    ["short", (i: number) => `agent-${i}`],
    ["long", (i: number) => `${i}-${"\"\u{1f600}".repeat(150)}`],
  ])("stays small for a huge roster with %s names", async (_, name) => {
    const path = huge(name);
    const { report } = await auditPath(path);
    expect(renderJson(report).length).toBeGreaterThan(200_000);

    const { structuredContent: result } = await call("rosterlint_audit", { path });
    expect(JSON.stringify(result).length).toBeLessThan(45_000);
    // The totals still describe the whole roster, and nothing goes missing without a count.
    expect(result.summary).toEqual(report.summary);
    for (const list of ["findings", "verdicts", "diagnostics"] as const) {
      expect(result[list].length).toBeGreaterThan(0);
      expect(result[list].length + result.omitted[list]).toBe(report[list].length);
    }
    expect(result.omitted.verdicts).toBeGreaterThan(0);
    expect(result.findings[0].severity).toBe("error");
    expect(result.findings[0].entities).toHaveLength(10);
    expect(result.findings[0].omitted.entities).toBe(report.findings[0]!.entities.length - 10);
    expect(result.verdicts.some((v: any) => v.verdict !== "keep")).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(/\\ud[89ab]/i);
  }, 30_000);
  it("shortens long errors", async () => {
    const { content } = await call("rosterlint_audit", { path: `/no/such/${long.repeat(5)}` });
    expect(content[0].text.length).toBeLessThanOrEqual(2_000);
  });
});

describe("rosterlint mcp and paths named mcp", () => {
  async function cli(...args: string[]) {
    let [stdout, stderr] = ["", ""];
    const code = await run(args, { stdout: (t) => (stdout += t), stderr: (t) => (stderr += t) });
    return { code, stdout, stderr };
  }
  /** A working directory whose `mcp` directory holds a roster. */
  const cwd = tempProject({ "mcp/roster.yaml": "agents: [{ id: linted, triggers: x }]" });
  mkdirSync(join(cwd, "help"));
  const spawn = (args: string[], input = "") => spawnSync(process.execPath, [CLI, ...args], { cwd, input, encoding: "utf8" });

  it("serves even where a directory named mcp exists, and exits when the client leaves", () => {
    const { status, stdout, stderr } = spawn(["mcp"], `${JSON.stringify(request("ping"))}\n`);
    expect({ status, stdout, stderr }).toEqual({ status: 0, stdout: '{"jsonrpc":"2.0","id":1,"result":{}}\n', stderr: "" });
  });
  it.each([[["./mcp"]], [["mcp/"]], [["--", "mcp"]], [["--no-color", "mcp"]]])("still lints the directory with %j", (args) => {
    const { status, stdout } = spawn(args);
    expect(status).toBe(0);
    expect(stdout).toContain("linted");
  });
  it("does not claim any other path", () => {
    expect(spawn(["help"]).stderr).toContain("no roster found in help");
  });
  it.each([[["mcp", "--strict"]], [["mcp", "extra"]]])("rejects %j and points to ./mcp", async (args) => {
    const { code, stdout, stderr } = await cli(...args);
    expect(code).toBe(3);
    expect(stdout).toBe("");
    expect(stderr).toContain("rosterlint ./mcp");
  });
  it("is in the help", async () => {
    expect((await cli("--help")).stdout).toContain("rosterlint mcp");
    expect(await cli("mcp", "--help")).toMatchObject({ code: 0, stdout: expect.stringContaining("MCP server") });
  });
});
