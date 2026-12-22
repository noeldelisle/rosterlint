import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lintRoster, loadRoster, type Finding, type RosterlintConfig } from "../src/index.js";
import { importsOf, statements } from "../src/util/instructions.js";
import { tempProject } from "./helpers.js";

async function lint(root: string, ruleId: string, config?: RosterlintConfig): Promise<Finding[]> {
  const roster = await loadRoster(root, { adapter: "instruction-files" });
  return lintRoster(roster, { config }).findings.filter((f) => f.ruleId === ruleId);
}
const project = (files: Record<string, string>, ruleId: string, config?: RosterlintConfig) =>
  lint(tempProject(files), ruleId, config);
const messages = (findings: Finding[]) => findings.map((f) => f.message);
const file = (text: string, path = "CLAUDE.md") => ({ path, text, bytes: text.length });

describe("instruction-files adapter", () => {
  it("finds files in the whole tree, but not in dependencies, worktrees or ignored paths", async () => {
    const root = tempProject({
      ".rosterlintignore": "legacy/\n",
      "AGENTS.md": "\uFEFFé",
      "a/b/CLAUDE.local.md": "x",
      ".claude/CLAUDE.md": "x",
      ".claude/worktrees/w/CLAUDE.md": "x",
      "node_modules/p/AGENTS.md": "x",
      "legacy/AGENTS.md": "x",
      "docs/agents.txt": "x",
    });
    const { instructionFiles } = await loadRoster(root, { adapter: "instruction-files" });
    expect(instructionFiles.map((f) => f.path)).toEqual([".claude/CLAUDE.md", "AGENTS.md", "a/b/CLAUDE.local.md"]);
    // Size on disk: three bytes of BOM and two of é.
    expect(instructionFiles[1]).toMatchObject({ bytes: 5, text: "é" });
  });
  it("makes a project with nothing but a CLAUDE.md lintable, and lists shared files once", async () => {
    expect((await loadRoster(tempProject({ "CLAUDE.md": "Be kind." }))).adapters).toEqual(["instruction-files"]);
    expect((await loadRoster(tempProject({ "AGENTS.md": "Be kind." }))).instructionFiles).toHaveLength(1);
  });
  it("records where a symlink leads", async () => {
    const root = tempProject({ "AGENTS.md": "x" });
    symlinkSync("AGENTS.md", join(root, "CLAUDE.md"));
    const { instructionFiles } = await loadRoster(root, { adapter: "instruction-files" });
    expect(instructionFiles.map((f) => f.target)).toEqual([undefined, "AGENTS.md"]);
  });
});

describe("reading instruction files", () => {
  it("rejoins wrapped lines, keeps line numbers, and drops comments and code", () => {
    const text = "# Title\n\n<!-- Never\ncomment. -->\n- First rule\n  goes on. Second\n  one.\n\n```\nNever code.\n```\nLast.\n";
    expect(statements(file(text)).map((s) => [s.line, s.text])).toEqual([
      [1, "Title"], [5, "First rule goes on."], [6, "Second one."], [12, "Last."],
    ]);
  });
  it("resolves imports like Claude Code", () => {
    const text = "See @../AGENTS.md, @./x.md and `@no.md`.\n```\n@code.md\n```\nMail me@example.com. @My\\ Docs/a.md\n";
    expect(importsOf(file(text, ".claude/CLAUDE.md"))).toEqual(["AGENTS.md", ".claude/x.md", ".claude/My Docs/a.md"]);
  });
});

describe("RL007 instruction-shadowing", () => {
  it("reports everything wrong with the shadowing fixture", async () => {
    const findings = await lint("tests/fixtures/shadowing", "RL007");
    expect(messages(findings)).toEqual([
      "CLAUDE.md hides AGENTS.md and packages/web/AGENTS.md from Claude Code",
      "AGENTS.override.md hides AGENTS.md from Codex",
      'instruction files contradict each other: "AGENTS.md", "CLAUDE.local.md"',
      "CLAUDE.md repeats 3 instructions of AGENTS.md",
      'instruction files contradict each other: "CLAUDE.local.md", "CLAUDE.md"',
    ]);
    expect(findings.every((f) => f.severity === "warn" && f.action === "fix" && f.suggestion)).toBe(true);
    expect(findings[0].suggestion).toBe(
      "Add the line `@AGENTS.md` to CLAUDE.md, and put a CLAUDE.md that contains `@AGENTS.md` next to each nested AGENTS.md.",
    );
    expect(findings[2].evidence).toEqual(['AGENTS.md:4 "Never push to main." ✗ CLAUDE.local.md:3 "You may push to main."']);
    expect(findings[2].entities).toMatchObject([
      { kind: "file", source: "CLAUDE.local.md", line: 3 },
      { kind: "file", source: "AGENTS.md", line: 4 },
    ]);
    // Wrapped differently in the two files, but the same sentence.
    expect(findings[3].evidence[2]).toContain("AGENTS.md:7 = CLAUDE.md:7");
  });
  it("accepts files that are linked by import", async () => {
    expect(await lint("tests/fixtures/linked", "RL007")).toEqual([]);
  });

  describe("hiding from Claude Code", () => {
    it("happens with a CLAUDE.local.md alone", async () => {
      const [finding] = await project({ "AGENTS.md": "a", "CLAUDE.local.md": "b" }, "RL007");
      expect(finding.message).toBe("CLAUDE.local.md hides AGENTS.md from Claude Code");
      expect(finding.suggestion).toContain("Add a CLAUDE.md next to it");
    });
    it("counts .claude/CLAUDE.md and gives the import path from there", async () => {
      const [finding] = await project({ "AGENTS.md": "a", ".claude/CLAUDE.md": "b" }, "RL007");
      expect(finding.suggestion).toBe("Add the line `@../AGENTS.md` to .claude/CLAUDE.md.");
    });
    it("does not reach sideways or upwards, or through a symlink", async () => {
      expect(await project({ "AGENTS.md": "a", "web/CLAUDE.md": "b", "api/AGENTS.md": "c" }, "RL007")).toEqual([]);
      const root = tempProject({ "AGENTS.md": "a" });
      symlinkSync("AGENTS.md", join(root, "CLAUDE.md"));
      expect(await lint(root, "RL007")).toEqual([]);
    });
    it("follows nested imports and ignores a mention in words", async () => {
      expect(await project({ "AGENTS.md": "a", "CLAUDE.md": "@x/CLAUDE.md", "x/CLAUDE.md": "@../AGENTS.md" }, "RL007")).toEqual([]);
      expect(await project({ "AGENTS.md": "a", "CLAUDE.md": "Read AGENTS.md first." }, "RL007")).toHaveLength(1);
    });
    it("suggests deleting a file that only imports, if that helps", async () => {
      const files = { "AGENTS.md": "a", "CLAUDE.md": "@AGENTS.md\n", "p/AGENTS.md": "b", "q/AGENTS.md": "c", "r/AGENTS.md": "d" };
      const [finding] = await project(files, "RL007");
      expect(finding.message).toBe("CLAUDE.md hides 3 AGENTS.md files from Claude Code");
      expect(finding.suggestion).toMatch(/^Delete CLAUDE\.md, which adds nothing/);
      const [first] = await project({ "CLAUDE.md": "Be kind.", "p/CLAUDE.md": "@AGENTS.md", "p/AGENTS.md": "b", "p/q/AGENTS.md": "c" }, "RL007");
      expect(first.message).toBe("p/CLAUDE.md hides p/q/AGENTS.md from Claude Code");
      expect(first.suggestion).toMatch(/^Put a CLAUDE\.md/);
    });
  });

  it("notices that an empty override still hides AGENTS.md", async () => {
    const [finding] = await project({ "AGENTS.md": "a", "AGENTS.override.md": "\n" }, "RL007");
    expect(finding).toMatchObject({ message: "AGENTS.override.md hides AGENTS.md from Codex", suggestion: "Delete the override." });
  });

  describe("contradictions", () => {
    const pair = async (outer: string, inner: string) =>
      messages(await project({ "AGENTS.md": outer, "web/AGENTS.md": inner }, "RL007")).length;
    it.each([
      ["Never push to main.", "Push to main when a change only touches docs."],
      ["Never auto-post.", "Always auto-post."],
      ["Always use tabs for indentation.", "Never use tabs for indentation."],
      ["You must not deploy to\nproduction.", "Agents may deploy to production."],
    ])("%j contradicts %j", async (a, b) => expect(await pair(a, b)).toBe(1));
    // Shapes that turned up as false alarms in public repositories.
    it.each([
      ["Never merge without passing tests.", "Merge once the tests pass."],
      ["Do not export evals or publish their results.", "Wait until after the last publish of evals."],
      ["An account that may not push to main opens a pull request.", "Push to main is limited to admins."],
      ["# Never push to main", "Push to main."],
      ["Never push to main.", "Push to your own branch."],
      ["Never deploy.", "Deploy to staging."],
    ])("%j is compatible with %j", async (a, b) => expect(await pair(a, b)).toBe(0));
    it("ignores files that no agent sees together", async () => {
      expect(await project({ "a/AGENTS.md": "Never push to main.", "b/AGENTS.md": "Push to main." }, "RL007")).toEqual([]);
    });
    it("compares linked files once", async () => {
      const root = tempProject({ "AGENTS.md": "Never push to main.", "web/AGENTS.md": "Push to main." });
      for (const dir of ["", "web"]) symlinkSync("AGENTS.md", join(root, dir, "CLAUDE.md"));
      expect(await lint(root, "RL007")).toHaveLength(1);
    });
  });

  it("needs three shared sentences, or all of a short file, to call it a copy", async () => {
    const [a, b, c, d] = ["Run the tests first.", "Write small pull requests.", "Ask before adding packages.", "Use plain English words."];
    const nested = (inner: string[], config?: RosterlintConfig) =>
      project({ "AGENTS.md": [a, b, c].join("\n\n"), "web/AGENTS.md": inner.join("\n\n") }, "RL007", config);
    expect(await nested([a, b, d])).toEqual([]);
    expect(await nested([a, b, c, d])).toHaveLength(1);
    expect(await nested([a])).toHaveLength(1);
    expect(await nested([a, b, d], { rules: { RL007: { minRepeated: 2 } } })).toHaveLength(1);
  });
});

describe("RL008 instruction-size-cap", () => {
  const LIMIT = 32768;
  /** Exactly `bytes` long, in 100-byte lines. */
  const text = (bytes: number) => `${"x".repeat(99)}\n`.repeat(Math.ceil(bytes / 100)).slice(0, bytes);
  const check = (files: Record<string, string>, config?: RosterlintConfig) => project(files, "RL008", config);

  it("stays quiet below 80%, warns up to the cap and fails above it", async () => {
    expect(await check({ "AGENTS.md": text(26214) })).toEqual([]);
    expect(await check({ "AGENTS.md": text(26215) })).toMatchObject([{ severity: "warn" }]);
    expect(await check({ "AGENTS.md": text(LIMIT) })).toMatchObject([
      { severity: "warn", message: "AGENTS.md is 32 KiB, 100% of the 32 KiB that Codex loads" },
    ]);
    const [over] = await check({ "AGENTS.md": text(LIMIT + 1) });
    expect(over).toMatchObject({ severity: "error", message: "AGENTS.md is 32 KiB, over the 32 KiB that Codex loads" });
    expect(over.evidence).toContain("Codex drops the last 1 bytes, from line 328 on");
    expect(over.entities[0].line).toBe(328);
    expect(over.suggestion).toContain("project_doc_max_bytes");
  });
  it("measures bytes, not characters", async () => {
    expect(await check({ "AGENTS.md": "é".repeat(LIMIT / 2 + 1) })).toMatchObject([{ severity: "error" }]);
  });
  it("adds up the files from the root down, and blames the one that crosses the cap", async () => {
    const findings = await check({ "AGENTS.md": text(20000), "a/AGENTS.md": text(20000), "a/b/AGENTS.md": text(100), "c/AGENTS.md": text(100) });
    expect(messages(findings)).toEqual(["a/AGENTS.md and the files above it add up to 39.1 KiB, over the 32 KiB that Codex loads"]);
    expect(findings[0].evidence).toEqual([
      "AGENTS.md: 20,000 bytes",
      "a/AGENTS.md: 20,000 bytes, limit 32,768",
      "Codex drops the last 7,232 bytes, from line 128 on",
    ]);
  });
  it("uses one warning for many directories near the cap", async () => {
    const findings = await check({ "AGENTS.md": text(26000), "a/AGENTS.md": text(300), "b/AGENTS.md": text(900), "c/AGENTS.md": text(400) });
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toMatch(/^b\/AGENTS\.md and the files above it/);
    expect(findings[0].evidence.at(-1)).toBe("and 2 other files in the same position");
  });
  it("counts an override instead of the file it replaces", async () => {
    const files = { "AGENTS.md": text(20000), "AGENTS.override.md": text(100), "a/AGENTS.md": text(20000) };
    expect(await check(files)).toEqual([]);
  });
  it("leaves files alone that Codex does not read", async () => {
    expect(await check({ "CLAUDE.md": text(50000), ".claude/AGENTS.md": text(50000) })).toEqual([]);
  });
  it("takes the limits from config, and an explicit level does not turn warnings into errors", async () => {
    expect(await check({ "AGENTS.md": text(900) }, { rules: { RL008: { maxBytes: 1000 } } })).toMatchObject([{ severity: "warn" }]);
    expect(await check({ "AGENTS.md": text(900) }, { rules: { RL008: { maxBytes: 1000, warnAt: 1 } } })).toEqual([]);
    expect(await check({ "AGENTS.md": text(900) }, { rules: { RL008: { level: "error", maxBytes: 1000 } } })).toMatchObject([{ severity: "warn" }]);
    expect(await check({ "AGENTS.md": text(1100) }, { rules: { RL008: { level: "warn", maxBytes: 1000 } } })).toMatchObject([{ severity: "warn" }]);
  });
  it("also works on a single AGENTS.md path", async () => {
    const root = tempProject({ "AGENTS.md": text(LIMIT + 1) });
    mkdirSync(join(root, "sub"));
    expect(lintRoster(await loadRoster(join(root, "AGENTS.md"))).summary.errors).toBe(1);
  });
});
