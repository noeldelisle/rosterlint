import { codexFiles, covers, isCodexFile, scopeOf } from "../util/instructions.js";
import { plural } from "../util/text.js";
import { instructionFilesOf, type Rule, type RuleFinding } from "./types.js";

const kib = (bytes: number) => `${(bytes / 1024).toFixed(1).replace(/\.0$/, "")} KiB`;
const count = (n: number) => n.toLocaleString("en-US");

/** 1-based line that holds byte `offset` of the text. */
const lineOfByte = (text: string, offset: number) =>
  Buffer.from(text).subarray(0, Math.max(0, offset)).toString("latin1").split("\n").length;

/**
 * Codex reads one file per directory from the project root down to where it was started, and stops
 * when their combined size reaches `project_doc_max_bytes`. The rest is cut off mid-file.
 */
export const instructionSizeCap: Rule = {
  id: "RL008",
  name: "instruction-size-cap",
  description: "AGENTS.md files that exceed, or come close to, the 32 KiB of project instructions that Codex loads.",
  severity: "error",
  check({ roster, options }) {
    const { maxBytes, warnAt } = options.RL008;
    const files = instructionFilesOf(roster);
    const loaded = codexFiles(files.map(({ item }) => item));
    const trim = "Move reference material into separate files that the agent opens when it needs them";

    const findings = files.flatMap(({ item, ref }): (RuleFinding & { total: number; chained: boolean })[] => {
      if (!isCodexFile(item.path)) return [];
      const scope = scopeOf(item.path);
      const above = loaded.filter((f) => scopeOf(f.path) !== scope && covers(scopeOf(f.path), scope));
      const before = above.reduce((sum, f) => sum + f.bytes, 0);
      const total = before + item.bytes;
      const limit = total > maxBytes ? maxBytes : maxBytes * warnAt;
      // Report the file that reaches the limit, not every file below it.
      if (total < limit || (before >= limit && item.bytes < limit)) return [];

      const size =
        before === 0 || item.bytes > maxBytes
          ? `${item.path} is ${kib(item.bytes)}`
          : `${item.path} and the files above it add up to ${kib(total)}`;
      const evidence = [
        ...above.map((f) => `${f.path}: ${count(f.bytes)} bytes`),
        `${item.path}: ${count(item.bytes)} bytes, limit ${count(maxBytes)}`,
      ];
      if (total <= maxBytes) {
        return [{
          total,
          chained: item.bytes < limit,
          message: `${size}, ${Math.floor((total / maxBytes) * 100)}% of the ${kib(maxBytes)} that Codex loads`,
          entities: [ref],
          action: "fix",
          severity: "warn",
          evidence,
          suggestion: `${trim}, before Codex starts to cut off the end.`,
        }];
      }
      const room = Math.max(0, maxBytes - before);
      const line = lineOfByte(item.text, room);
      evidence.push(`Codex drops the last ${count(item.bytes - room)} bytes, from line ${line} on`);
      return [{
        total,
        chained: item.bytes <= maxBytes,
        message: `${size}, over the ${kib(maxBytes)} that Codex loads`,
        entities: [{ ...ref, line }],
        action: "fix",
        evidence,
        suggestion: `${trim}, or have everyone who uses Codex here raise \`project_doc_max_bytes\`.`,
      }];
    });
    // A large root file puts every directory below it near the limit. One warning, for the fullest, is enough.
    const near = findings.filter((f) => f.chained && f.severity === "warn").sort((a, b) => b.total - a.total);
    if (near.length > 1) near[0].evidence?.push(`and ${plural(near.length - 1, "other file")} in the same position`);
    return findings.filter((f) => !near.slice(1).includes(f)).map(({ total: _total, chained: _chained, ...f }) => f);
  },
};
