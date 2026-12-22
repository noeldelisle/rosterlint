import matter from "gray-matter";
import { loadAll, YAMLException } from "js-yaml";
import { RosterlintError } from "../errors.js";
import { escapeRegExp } from "./text.js";

/**
 * Parses YAML (and therefore JSON). Error text is rebuilt from the reason and position because the
 * library's own message quotes the file, which could echo a secret.
 */
export function parseYaml(text: string, source: string): unknown {
  let docs: unknown[];
  try {
    docs = loadAll(text) as unknown[];
  } catch (error) {
    if (!(error instanceof YAMLException)) throw error;
    const line = error.mark ? ` (line ${error.mark.line + 1})` : "";
    throw new RosterlintError(`${source}: invalid YAML: ${error.reason}${line}`);
  }
  if (docs.length > 1) throw new RosterlintError(`${source}: expected one YAML document, found ${docs.length}`);
  return docs[0] ?? undefined;
}

export function parseJson(text: string, source: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new RosterlintError(`${source}: invalid JSON`);
  }
}

export function parseData(text: string, source: string): unknown {
  return source.endsWith(".json") ? parseJson(text, source) : parseYaml(text, source);
}

/** 1-based line that holds character `index` of `text`. */
export const lineAt = (text: string, index: number) => text.slice(0, index).split("\n").length;

/**
 * Line of the `nth` entry with this id under a top-level key of a YAML or JSON file, or anywhere in
 * it if `section` is undefined. Reports use it to point at the entry, so a miss is harmless.
 */
export function findIdLine(text: string, section: string | undefined, id: string, nth = 0): number | undefined {
  const start = section ? new RegExp(`^[\\s{]*["']?${section}["']?\\s*:`, "m").exec(text)?.index : 0;
  if (start === undefined) return undefined;
  const entry = new RegExp(`(?<=[\\s{,-]|^)["']?id["']?\\s*:\\s*(["']?)${escapeRegExp(id)}\\1(?=\\s*(?:[,}#\\r\\n]|$))`, "g");
  entry.lastIndex = start;
  let match = entry.exec(text);
  for (let i = 0; i < nth && match; i++) match = entry.exec(text);
  return match ? lineAt(text, match.index) : undefined;
}

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function refuseCode(): never {
  throw new RosterlintError("executable frontmatter is not supported");
}

/** Reads one-line `key: value` pairs from frontmatter that is not strictly valid YAML. */
function lenientFrontmatter(block: string): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const line of block.split(/\r?\n/)) {
    const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (match) data[match[1]] = match[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return data;
}

export interface Frontmatter {
  data: Record<string, unknown>;
  body: string;
  /** True if the block was not valid YAML and was read line by line. */
  lenient: boolean;
}

export function parseFrontmatter(text: string, source: string): Frontmatter {
  // gray-matter evaluates `---js` blocks by default, so accept plain `---` only.
  if (/^---[^\S\r\n]*[^\s-]/.test(text)) {
    throw new RosterlintError(`${source}: only plain YAML frontmatter is supported`);
  }
  try {
    const parsed = matter(text, {
      language: "yaml",
      engines: {
        yaml: (block: string) => asRecord(parseYaml(block, source)),
        js: refuseCode,
        javascript: refuseCode,
        coffee: refuseCode,
      },
    });
    return { data: asRecord(parsed.data), body: parsed.content, lenient: false };
  } catch (error) {
    // Agent descriptions often hold an unquoted colon, which YAML rejects but agent tools accept.
    const match = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)([\s\S]*)$/.exec(text);
    if (!match) throw error;
    return { data: lenientFrontmatter(match[1]), body: match[2], lenient: true };
  }
}

const FIELD = (names: string) => new RegExp(`^\\s*(?:[-*+]\\s+)?[*_]{0,2}(?:${names})[*_]{0,2}\\s*:\\s*[*_]{0,2}\\s*(\\S.*)$`, "im");
const OWNER = FIELD("owner|owned by|maintainer");
const ESCALATION = FIELD("escalation(?: target| path| contact)?|escalates? to");
const APPROVAL = FIELD("approvals?(?: boundary| required| policy)?|requires approval");

/** Finds `Owner: x`, `Escalation: y` and `Approval: z` lines in an instruction body. */
export function extractGovernance(text: string): { owner?: string; escalation?: string; approval?: string } {
  const pick = (re: RegExp) => re.exec(text)?.[1].trim();
  return {
    owner: pick(OWNER),
    escalation: pick(ESCALATION) ?? /\bescalates? to ([@#]?[\w./-]*\w)/i.exec(text)?.[1],
    approval: pick(APPROVAL),
  };
}
