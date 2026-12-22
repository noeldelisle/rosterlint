import { posix } from "node:path";
import type { InstructionFile } from "../schema/roster.js";
import {
  codexFiles, covers, importsOf, isClaudeFile, isCodexFile, isOverride, scopeOf, statements, type Statement,
} from "../util/instructions.js";
import { plural, truncate } from "../util/text.js";
import { conflicts, isInstruction, parseDirectives, type Directive } from "./rule-conflict.js";
import { instructionFilesOf, listIds, type Indexed, type Rule, type RuleFinding } from "./types.js";

type File = Indexed<InstructionFile>;

const MAX_EVIDENCE = 3;
const at = (file: File, line: number) => `${file.item.path}:${line}`;
const realPath = ({ item }: File) => item.target ?? item.path;

/** Sentences long enough that sharing them is a copy and not a coincidence, by normalized text. */
function repeatable(all: Statement[]): Map<string, Statement> {
  const out = new Map<string, Statement>();
  for (const s of all) {
    const words = s.text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    const key = words.join(" ");
    if (words.length >= 4 && !out.has(key)) out.set(key, s);
  }
  return out;
}

/** "Never merge without tests" does not rule out merging. */
const isConditional = (d: Directive) =>
  d.stance === "forbid" && /\b(?:without|unless|until|except|before|after|if|when|while|during)\b/i.test(d.text);

/** Stricter than RL006 between two files: a shared target, or two rules that apply to everything. */
const contradict = (a: Directive, b: Directive) =>
  !isConditional(a) &&
  !isConditional(b) &&
  (conflicts(a, b, true) || (a.objects.size === 0 && b.objects.size === 0 && conflicts(a, b, false)));

function listEvidence(lines: string[]): string[] {
  const rest = lines.length - MAX_EVIDENCE;
  return rest > 0 ? [...lines.slice(0, MAX_EVIDENCE), `and ${rest} more`] : lines;
}

/** `AGENTS.md` files that Claude Code skips because a CLAUDE.md applies, one finding per CLAUDE.md. */
function hiddenFromClaude(files: File[]): { findings: RuleFinding[]; hidden: Set<File> } {
  const claude = files.filter((f) => isClaudeFile(f.item.path));
  const reachable = new Set(claude.map(realPath));
  // Imports can be nested, so keep going until nothing new turns up.
  for (let size = 0; size !== reachable.size; ) {
    size = reachable.size;
    for (const f of files) if (reachable.has(realPath(f))) for (const path of importsOf(f.item)) {
      reachable.add(files.find((g) => g.item.path === path)?.item.target ?? path);
    }
  }
  const byHider = new Map<File, File[]>();
  for (const f of files) {
    if (isClaudeFile(f.item.path) || isOverride(f.item.path) || reachable.has(realPath(f))) continue;
    const hiders = claude.filter((c) => covers(scopeOf(c.item.path), scopeOf(f.item.path)));
    if (!hiders.length) continue;
    // The nearest one, and CLAUDE.md before CLAUDE.local.md, because that is where an import belongs.
    const local = (c: File) => Number(c.item.path.endsWith(".local.md"));
    hiders.sort((a, b) => scopeOf(b.item.path).length - scopeOf(a.item.path).length || local(a) - local(b));
    byHider.set(hiders[0], [...(byHider.get(hiders[0]) ?? []), f]);
  }
  const findings = [...byHider].map(([hider, hidden]): RuleFinding => {
    const beside = hidden.find((f) => scopeOf(f.item.path) === scopeOf(hider.item.path));
    const nested = hidden.filter((f) => f !== beside);
    const target = beside && posix.relative(posix.dirname(hider.item.path), beside.item.path);
    const steps = [
      ...(target
        ? [hider.item.path.endsWith(".local.md")
            ? `add a CLAUDE.md next to it that contains \`@${target}\``
            : `add the line \`@${target}\` to ${hider.item.path}`]
        : []),
      ...(nested.length ? ["put a CLAUDE.md that contains `@AGENTS.md` next to each nested AGENTS.md"] : []),
    ].join(", and ");
    // Nothing but an import or a link: Claude Code reads AGENTS.md by itself, so the file only gets in the way.
    const addsNothing = hider.item.target !== undefined || /^(?:\s*@\S+)+\s*$/.test(hider.item.text);
    const alone = hidden.every((f) => claude.every((c) => c === hider || !covers(scopeOf(c.item.path), scopeOf(f.item.path))));
    const redundant = addsNothing && alone;
    const paths = hidden.map((f) => f.item.path);
    return {
      message: `${hider.item.path} hides ${paths.length > 2 ? `${paths.length} AGENTS.md files` : paths.join(" and ")} from Claude Code`,
      entities: [hider.ref, ...hidden.map((f) => f.ref)],
      action: "fix",
      evidence: [
        "By default Claude Code reads AGENTS.md only where no CLAUDE.md or CLAUDE.local.md applies",
        ...(paths.length > 2 ? listEvidence(paths) : []),
      ],
      suggestion: `${redundant ? `Delete ${hider.item.path}, which adds nothing to AGENTS.md, or ` : ""}${redundant ? steps : `${steps[0].toUpperCase()}${steps.slice(1)}`}.`,
    };
  });
  return { findings, hidden: new Set([...byHider.values()].flat()) };
}

/** `AGENTS.md` files that Codex skips because an AGENTS.override.md sits next to them. */
function hiddenFromCodex(files: File[]): RuleFinding[] {
  return files.filter((f) => isOverride(f.item.path) && isCodexFile(f.item.path)).flatMap((override) => {
    const path = posix.join(posix.dirname(override.item.path), "AGENTS.md");
    const base = files.find((f) => f.item.path === path);
    if (!base || realPath(base) === realPath(override)) return [];
    const empty = !override.item.text.trim();
    return {
      message: `${override.item.path} hides ${path} from Codex`,
      entities: [override.ref, base.ref],
      action: "fix" as const,
      evidence: [`Codex reads one file per directory and prefers the override${empty ? ", even though it is empty" : ""}`],
      suggestion: `${empty ? "Delete" : `Move what is still needed into ${path} and delete`} the override.`,
    };
  });
}

/**
 * - `together`: one tool loads both files
 * - `parallel`: they cover the same directory for different tools
 */
function relation(a: File, b: File, codex: Set<InstructionFile>, hidden: Set<File>): "together" | "parallel" | undefined {
  const [outer, inner] = [scopeOf(a.item.path), scopeOf(b.item.path)];
  if (realPath(a) === realPath(b) || !(covers(outer, inner) || covers(inner, outer))) return undefined;
  const claude = (f: File) => !hidden.has(f) && !isOverride(f.item.path);
  if ((codex.has(a.item) && codex.has(b.item)) || (claude(a) && claude(b))) return "together";
  // Two files for Codex in one directory are an override, which has its own finding.
  return outer === inner && isClaudeFile(a.item.path) !== isClaudeFile(b.item.path) ? "parallel" : undefined;
}

export const instructionShadowing: Rule = {
  id: "RL007",
  name: "instruction-shadowing",
  description: "AGENTS.md and CLAUDE.md files that hide, repeat or contradict each other.",
  severity: "warn",
  check({ roster, options }) {
    // Outermost first, so that evidence reads from the general file to the specific one.
    const depth = (f: File) => (scopeOf(f.item.path) ? scopeOf(f.item.path).split("/").length : 0);
    const files = instructionFilesOf(roster).sort((a, b) => depth(a) - depth(b));
    const { findings, hidden } = hiddenFromClaude(files);
    findings.push(...hiddenFromCodex(files));

    const codex = new Set(codexFiles(files.map((f) => f.item)));
    const facts = files.map((file) => {
      const all = statements(file.item).filter((s) => !s.heading);
      const rules = all
        .flatMap((s) => parseDirectives(s.text).map((directive) => ({ directive, line: s.line })))
        .filter(({ directive }) => isInstruction(directive));
      return { file, sentences: repeatable(all), rules };
    });
    // With symlinks, one pair of texts can go by several pairs of names.
    const compared = new Set<string>();
    for (const [i, a] of facts.entries()) {
      for (const b of facts.slice(i + 1)) {
        const related = relation(a.file, b.file, codex, hidden);
        const pair = `${realPath(a.file)}\n${realPath(b.file)}`;
        if (!related || compared.has(pair)) continue;
        compared.add(pair);

        const clashes = a.rules.flatMap((x) =>
          b.rules.filter((y) => contradict(x.directive, y.directive)).map((y) => ({ x, y })),
        );
        if (clashes.length) {
          findings.push({
            message: `instruction files contradict each other: ${listIds([a.file.ref, b.file.ref])}`,
            entities: [{ ...b.file.ref, line: clashes[0].y.line }, { ...a.file.ref, line: clashes[0].x.line }],
            action: "fix",
            evidence: listEvidence(clashes.map(({ x, y }) =>
              `${at(a.file, x.line)} "${truncate(x.directive.text)}" ✗ ${at(b.file, y.line)} "${truncate(y.directive.text)}"`,
            )),
            suggestion:
              related === "together"
                ? "Agents see both rules and may follow either. Delete one, or make the exception explicit in both."
                : "Codex and Claude Code now follow different rules. Decide which one is right and keep it in one file.",
          });
        }

        const shared = [...a.sentences].filter(([key]) => b.sentences.has(key)).map(([key, x]) => ({ x, y: b.sentences.get(key)! }));
        const smaller = Math.min(a.sentences.size, b.sentences.size);
        if (shared.length && shared.length >= Math.min(options.RL007.minRepeated, smaller)) {
          findings.push({
            message: `${b.file.item.path} repeats ${plural(shared.length, "instruction")} of ${a.file.item.path}`,
            entities: [{ ...b.file.ref, line: shared[0].y.line }, { ...a.file.ref, line: shared[0].x.line }],
            action: "fix",
            evidence: listEvidence(shared.map(({ x, y }) => `${at(a.file, x.line)} = ${at(b.file, y.line)} "${truncate(x.text)}"`)),
            suggestion:
              related === "together"
                ? `Delete the copy in ${b.file.item.path}: agents that load it load ${a.file.item.path} too.`
                : "Keep the shared rules in AGENTS.md, and replace the copy with an `@AGENTS.md` import.",
          });
        }
      }
    }
    return findings;
  },
};
