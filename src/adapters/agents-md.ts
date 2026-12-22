import { posix } from "node:path";
import { RosterlintError } from "../errors.js";
import { RoutineSchema, type AgentSpec, type Policy, type Routine } from "../schema/roster.js";
import { asRecord, extractGovernance, findIdLine, parseData } from "../util/parse.js";
import { createSafeFs } from "../util/safe-fs.js";
import { buildRoster, parseEntry } from "./build.js";
import { readInstructionFile } from "./instruction-files.js";
import type { Adapter, AdapterOptions } from "./types.js";

const AGENTS_FILE = "AGENTS.md";
const ALLOW = [AGENTS_FILE, "routines/*.yaml", "routines/*.yml", "routines/*.json"];

const open = (rootDir: string, options?: AdapterOptions) =>
  createSafeFs(rootDir, { allow: ALLOW, ignore: options?.ignore });

interface Section {
  level: number;
  title: string;
  body: string;
  /** 1-based line of the heading. */
  line: number;
}

/** Splits markdown at ATX headings, ignoring `#` lines inside fenced code. */
export function splitSections(markdown: string): Section[] {
  const sections: Section[] = [{ level: 0, title: "", body: "", line: 1 }];
  let fence: string | undefined;
  for (const [index, line] of markdown.split(/\r?\n/).entries()) {
    const marker = /^\s*(```|~~~)/.exec(line)?.[1];
    if (marker && (!fence || fence === marker)) fence = fence ? undefined : marker;
    const heading = fence ? null : /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    if (heading) {
      const title = heading[2].replace(/[*_`]/g, "").trim();
      sections.push({ level: heading[1].length, title, body: "", line: index + 1 });
    } else sections[sections.length - 1].body += `${line}\n`;
  }
  return sections;
}

const slug = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

/** `- Key: value` lines that map onto agent fields. */
const FIELDS: Record<string, keyof AgentSpec> = {
  id: "id",
  description: "description",
  role: "description",
  responsibilities: "responsibilities",
  responsibility: "responsibilities",
  keywords: "keywords",
  outputs: "outputs",
  output: "outputs",
  channel: "outputs",
  channels: "outputs",
  triggers: "triggers",
  trigger: "triggers",
  schedule: "triggers",
  tasks: "tasks",
  routines: "routines",
  status: "status",
  owner: "owner",
  escalation: "escalation",
  approval: "approval",
};

function toAgent({ title, body, line }: Section): AgentSpec {
  const fields: Record<string, string> = {};
  const prose: string[] = [];
  for (const text of body.split("\n")) {
    const match = /^\s*(?:[-*+]\s+)?[*_]{0,2}([A-Za-z]+)[*_]{0,2}\s*:\s*[*_]{0,2}\s*(\S.*)$/.exec(text);
    const key = match && FIELDS[match[1].toLowerCase()];
    if (key) fields[key] = match[2].replace(/`/g, "").trim();
    else prose.push(text);
  }
  const instructions = prose.join("\n").trim();
  const status = fields.status?.toLowerCase();
  return {
    // Prose agents are called by name, as with Claude Code. Only an empty section has nothing to do.
    triggers: instructions || fields.description ? ["on-demand"] : [],
    // Values read from the body come first so that explicit fields win.
    ...extractGovernance(body),
    description: instructions.split(/\n\s*\n/)[0],
    ...fields,
    id: fields.id ?? slug(title),
    name: title,
    instructions,
    status: status === "paused" || status === "disabled" ? status : "active",
    source: AGENTS_FILE,
    line,
  };
}

/**
 * Agents are the subsections of an "Agents" (or "Bots", "Roster") heading, or any heading written
 * as "Agent: name". Every other section is standing policy for the whole fleet.
 */
export function parseAgentsMd(markdown: string): { agents: AgentSpec[]; policies: Policy[] } {
  const agents: AgentSpec[] = [];
  const policies: Policy[] = [];
  const sections = splitSections(markdown);
  let container: number | undefined;
  let current: Section | undefined;
  const finish = () => {
    if (current) agents.push(toAgent(current));
    current = undefined;
  };
  for (const { level, title, body, line } of sections) {
    if (current && level > current.level) {
      current.body += `\n${title}\n${body}`;
      continue;
    }
    finish();
    if (container !== undefined && level <= container) container = undefined;
    const labelled = /^(?:agent|bot)\s*[:–—-]\s*(.+)$/i.exec(title);
    if (labelled || (container !== undefined && level === container + 1)) {
      current = { level, title: labelled?.[1] ?? title, body, line };
      continue;
    }
    if (/^(?:the\s+)?(?:agents|bots|roster|agent roster)$/i.test(title) && level > 0) container = level;
    if (body.trim()) policies.push({ id: slug(title) || "agents-md", text: body.trim(), source: AGENTS_FILE, line });
  }
  finish();
  return { agents, policies };
}

/** AGENTS.md (Codex and others) plus an optional `routines/` directory. */
export const agentsMd: Adapter = {
  id: "agents-md",
  async detect(rootDir, options) {
    return (await open(rootDir, options)).exists(AGENTS_FILE);
  },
  async load(rootDir, options) {
    const fs = await open(rootDir, options);
    const markdown = await fs.read(AGENTS_FILE);
    if (markdown === undefined) throw new RosterlintError(`no ${AGENTS_FILE} in ${rootDir}`);
    const diagnostics: string[] = [];
    const routines: Routine[] = [];
    for (const source of (await fs.files()).filter((f) => f !== AGENTS_FILE)) {
      const text = (await fs.read(source)) ?? "";
      const data = parseData(text, source);
      if (data === undefined) continue;
      // One routine per file, a list, or `{ routines: [...] }`.
      const nested = asRecord(data).routines;
      const entries = Array.isArray(data) ? data : Array.isArray(nested) ? nested : [data];
      const fallbackId = posix.basename(source).replace(/\.\w+$/, "");
      entries.forEach((entry, i) => {
        const id = entries.length === 1 ? fallbackId : `${fallbackId}-${i + 1}`;
        const raw = { id, ...asRecord(entry) };
        const line = entries.length === 1 ? 1 : findIdLine(text, Array.isArray(data) ? undefined : "routines", String(raw.id));
        routines.push(parseEntry(RoutineSchema, raw, `routine ${i + 1}`, source, diagnostics, line));
      });
    }
    const { agents, policies } = parseAgentsMd(markdown);
    if (!agents.length) diagnostics.push(`${AGENTS_FILE}: no agent sections found; treated as fleet policy only`);
    return buildRoster("agents-md", {
      name: posix.basename(rootDir.replaceAll("\\", "/")),
      agents,
      policies,
      routines,
      // Nested files need the instruction-files adapter; this keeps `rosterlint AGENTS.md` useful.
      instructionFiles: [await readInstructionFile(fs, AGENTS_FILE)].filter((f) => f !== undefined),
      diagnostics: [...diagnostics, ...fs.skipped],
    });
  },
};
