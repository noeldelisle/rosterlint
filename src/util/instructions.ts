import { posix } from "node:path";
import type { InstructionFile } from "../schema/roster.js";
import { sentences } from "./text.js";

/** The directory a file's instructions apply to: `.claude/CLAUDE.md` speaks for the parent. "" is the root. */
export function scopeOf(path: string): string {
  const dir = posix.dirname(path).replace(/(^|\/)\.claude$/, "");
  return dir === "." ? "" : dir;
}

/** Whether instructions for `outer` also reach `inner`. True for the same directory. */
export const covers = (outer: string, inner: string) => outer === "" || inner === outer || inner.startsWith(`${outer}/`);

export const isClaudeFile = (path: string) => /(?:^|\/)CLAUDE(?:\.local)?\.md$/.test(path);
export const isOverride = (path: string) => posix.basename(path) === "AGENTS.override.md";

/** Files Codex looks at. It does not search `.claude/`. */
export const isCodexFile = (path: string) => !isClaudeFile(path) && !/(?:^|\/)\.claude\//.test(path);

/** Codex takes one file per directory, and AGENTS.override.md wins even if it is empty. */
export function codexFiles<T extends { path: string }>(files: readonly T[]): T[] {
  const overridden = new Set(files.filter((f) => isOverride(f.path)).map((f) => scopeOf(f.path)));
  return files.filter((f) => isCodexFile(f.path) && (isOverride(f.path) || !overridden.has(scopeOf(f.path))));
}

const blank = (text: string) => text.replace(/[^\n]/g, "");

/** Drops HTML comments and fenced code but keeps every line where it was. */
function prose(text: string): string {
  return text
    .replace(/<!--[\s\S]*?(?:-->|$)/g, blank)
    .replace(/^[^\S\n]*(```|~~~)[\s\S]*?(?:^[^\S\n]*\1.*$|(?![\s\S]))/gm, blank);
}

export interface Statement {
  text: string;
  line: number;
  heading: boolean;
}

/** Sentence-sized pieces of a file, with the line each one starts on. Hard-wrapped lines are rejoined. */
export function statements(file: InstructionFile): Statement[] {
  const blocks: { heading: boolean; lines: { text: string; line: number }[] }[] = [];
  let open = false;
  for (const [i, raw] of prose(file.text).split(/\r?\n/).entries()) {
    const text = raw.trim();
    const heading = /^#/.test(text);
    const starts = heading || /^(?:[-*+>|]|\d+[.)])(?:\s|$)/.test(text);
    if (text && open && !starts) blocks[blocks.length - 1].lines.push({ text, line: i + 1 });
    else if (text) blocks.push({ heading, lines: [{ text, line: i + 1 }] });
    open = text !== "" && !heading;
  }
  return blocks.flatMap(({ heading, lines }) => {
    let offset = 0;
    const starts = lines.map(({ text, line }) => {
      const start = { offset, line };
      offset += text.length + 1;
      return start;
    });
    const joined = lines.map((l) => l.text).join(" ");
    return [...joined.matchAll(/\S.*?(?:[.!?;](?=\s)|$)/g)].flatMap((piece) => {
      const line = starts.findLast((s) => s.offset <= piece.index)!.line;
      return sentences(piece[0]).map((text) => ({ text, line, heading }));
    });
  });
}

/** Paths that a file pulls in with Claude Code's `@path` syntax, relative to the roster root. */
export function importsOf(file: InstructionFile): string[] {
  const text = prose(file.text).replace(/`[^`\n]*`/g, "");
  return [...text.matchAll(/(?:^|\s)@((?:\\ |[^\s\\])+)/g)].map(([, path]) =>
    posix.normalize(posix.join(posix.dirname(file.path), path.replace(/\\ /g, " ").replace(/[.,;:)]+$/, ""))),
  );
}
