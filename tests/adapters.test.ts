import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSafeFs, loadRoster } from "../src/index.js";
import { createIgnore } from "../src/util/glob.js";
import { redact } from "../src/util/redact.js";
import { isDenied } from "../src/util/safe-fs.js";
import { tempProject } from "./helpers.js";

const fixture = (name: string) => `tests/fixtures/${name}`;

describe("generic-yaml", () => {
  it("normalizes lists, statuses and policies, and notes unknown keys", async () => {
    const root = tempProject({
      "roster.yaml": "policies: [Be kind.]\nagents:\n  - { id: a, outputs: 'x, y', enabled: false, ownr: me }\n",
    });
    const roster = await loadRoster(root);
    expect(roster).toMatchObject({
      adapters: ["generic-yaml"],
      policies: [{ id: "policy-1", text: "Be kind.", source: "roster.yaml" }],
      agents: [{ id: "a", outputs: ["x", "y"], status: "disabled", source: "roster.yaml" }],
    });
    expect(roster.diagnostics.join()).toContain("ownr");
  });
  it("reads JSON, a direct file path, and an empty file", async () => {
    const root = tempProject({ "roster.json": '{"agents":[{"id":"a"}]}' });
    expect((await loadRoster(join(root, "roster.json"))).agents).toHaveLength(1);
    expect((await loadRoster(tempProject({ "roster.yaml": "# nothing yet\n" }))).agents).toEqual([]);
  });
  it("explains invalid input without quoting it", async () => {
    await expect(loadRoster(tempProject({ "roster.yaml": "agents: [{ name: x }]" }))).rejects.toThrow(/agents\.0.*id/);
    const broken = tempProject({ "roster.yaml": "a: b: hunter2secret" });
    const error = await loadRoster(broken).catch((e: Error) => e);
    expect((error as Error).message).toMatch(/invalid YAML.*line 1/);
    expect((error as Error).message).not.toContain("hunter2secret");
    const two = tempProject({ "roster.yaml": "", "roster.json": "{}" });
    await expect(loadRoster(two)).rejects.toThrow(/keep only one/);
  });
});

describe("claude-code", () => {
  it("parses agents, governance lines and allowlisted settings", async () => {
    const roster = await loadRoster(fixture("claude"));
    expect(roster.agents.map((a) => a.id)).toEqual(["docs-writer", "code-reviewer"]);
    const [docs, reviewer] = roster.agents;
    // The unquoted colon makes this frontmatter invalid YAML; Claude Code still accepts it.
    expect(reviewer).toMatchObject({
      description: 'Use this agent for reviews. Examples: user: "review my PR"',
      owner: "@maya",
      escalation: "#eng-leads",
      approval: ".claude/settings.json permissions: default mode default, 1 deny rule",
      source: ".claude/agents/reviewer.md",
    });
    expect(docs).toMatchObject({ owner: "@sam", outputs: ["docs/site"], approval: undefined });
    expect(roster.integrations.map((i) => i.name)).toEqual(["github"]);
    expect(roster.diagnostics.join()).toContain("README.md");
    expect(JSON.stringify(roster)).not.toMatch(/settings-env-value|mcp-env-value/);
  });
  it("never evaluates JavaScript frontmatter", async () => {
    const root = tempProject({
      ".claude/agents/evil.md": "---js\n{ name: (globalThis.pwned = 'yes') }\n---\nhi\n",
    });
    await expect(loadRoster(root)).rejects.toThrow(/only plain YAML/);
    expect((globalThis as Record<string, unknown>).pwned).toBeUndefined();
  });
});

describe("agents-md", () => {
  it("separates agents from fleet policy and reads routines", async () => {
    const roster = await loadRoster(fixture("agents-md"));
    expect(roster.agents).toMatchObject([
      { id: "release-bot", name: "Release Bot", owner: "@sam", status: "paused", outputs: ["#releases", "acme/web"] },
      { id: "triage-bot", description: "Labels incoming issues." },
    ]);
    expect(roster.agents[0].instructions).toContain("Tags are signed.");
    expect(roster.policies.map((p) => p.id)).toEqual(["fleet-handbook", "agents", "style"]);
    expect(roster.routines.map((r) => r.id)).toEqual(["a", "misc-2", "triage"]);
    expect(roster.diagnostics.join()).toContain("colour");
  });
});

describe("loadRoster", () => {
  it("merges every detected adapter, or uses the one asked for", async () => {
    const root = tempProject({ "roster.yaml": "agents: [{ id: a }]", "AGENTS.md": "Never push to main.\n" });
    expect((await loadRoster(root)).adapters).toEqual(["generic-yaml", "agents-md", "instruction-files"]);
    expect((await loadRoster(root, { adapter: "agents-md" })).agents).toEqual([]);
    await expect(loadRoster(root, { adapter: "nope" })).rejects.toThrow(/unknown adapter/);
  });
  it("fails clearly when there is nothing to lint", async () => {
    await expect(loadRoster(tempProject({}))).rejects.toThrow(/no roster found/);
    await expect(loadRoster("does/not/exist")).rejects.toThrow(/path not found/);
  });
  it("honors .rosterlintignore and config ignores", async () => {
    const md = (n: string) => `---\nname: ${n}\ndescription: d\n---\n`;
    const root = tempProject({
      ".rosterlintignore": "# drafts\ndrafts/\n",
      ".claude/agents/a.md": md("a"),
      ".claude/agents/b.md": md("b"),
      ".claude/agents/drafts/c.md": md("c"),
    });
    const { agents } = await loadRoster(root, { ignore: ["b.md"] });
    expect(agents.map((a) => a.id)).toEqual(["a"]);
  });
});

describe("file safety", () => {
  it("refuses files outside the allowlist, protected names and escaping symlinks", async () => {
    const outside = tempProject({ "x.md": "outside" });
    const root = tempProject({ ".env": "TOKEN=1", "a.md": "ok", "other.txt": "no" });
    mkdirSync(join(root, "sub"));
    writeFileSync(join(root, "sub", "b.md"), "nested");
    symlinkSync(join(root, ".env"), join(root, "env.md"));
    symlinkSync(join(outside, "x.md"), join(root, "out.md"));
    const fs = await createSafeFs(root, { allow: ["*.md", ".env"] });
    expect(await fs.files()).toEqual(["a.md"]);
    for (const path of [".env", "other.txt", "env.md", "out.md", "sub/b.md", "../x.md"]) {
      expect(await fs.read(path), path).toBeUndefined();
    }
    expect(fs.skipped.join()).toMatch(/env\.md.*out\.md|out\.md.*env\.md/);
  });
  it("knows protected names", () => {
    for (const p of [".env.local", "secrets.yaml", "a/cookies.sqlite", "chat.db", "id_rsa", "x.pem"]) expect(isDenied(p), p).toBe(true);
    for (const p of ["secrets-rotator.md", "roster.yaml", ".claude/agents/environment.md"]) expect(isDenied(p), p).toBe(false);
  });
  it("matches ignore patterns like git", () => {
    const ignored = createIgnore(["*.md", "!keep.md", "/top.yaml", "dir/"]);
    expect(["a.md", "x/a.md", "top.yaml", "dir/f"].every(ignored)).toBe(true);
    expect(["keep.md", "x/top.yaml", "dirx/f"].some(ignored)).toBe(false);
  });
  it.each([
    `ghp_${"a".repeat(36)}`,
    "AKIAABCDEFGHIJKLMNOP",
    "api_key: abcdef123456",
    "Authorization: Bearer abcdefghijklmnop",
    "postgres://user:hunter22@host/db",
    "https://hooks.slack.com/services/T000/B000/XXXX",
  ])("redacts %s", (text) => expect(redact(text)).toContain("[REDACTED]"));
  it("leaves ordinary text alone", () => {
    const text = "Rotates API tokens weekly. Escalate to #sec. See https://acme.example/docs";
    expect(redact(text)).toBe(text);
  });
});
