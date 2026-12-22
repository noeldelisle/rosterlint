import { posix } from "node:path";
import type { AgentSpec, Status } from "../schema/roster.js";
import { asRecord, extractGovernance, parseFrontmatter, parseJson } from "../util/parse.js";
import { createSafeFs } from "../util/safe-fs.js";
import { buildRoster } from "./build.js";
import type { Adapter, AdapterOptions } from "./types.js";

const AGENTS = ".claude/agents/**/*.md";
const MCP = ".mcp.json";
const SETTINGS = ".claude/settings.json";

const open = (rootDir: string, options?: AdapterOptions) =>
  createSafeFs(rootDir, { allow: [AGENTS, MCP, SETTINGS], ignore: options?.ignore });

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);
const list = (value: unknown): string[] | string | undefined =>
  Array.isArray(value) ? value.map(String).filter((v) => v.trim()) : str(value);

/** Describes the approval boundary that project permissions impose on every agent, if any. */
function permissionBoundary(settings: Record<string, unknown>): string | undefined {
  const permissions = asRecord(settings.permissions);
  const mode = str(permissions.defaultMode);
  if (mode === "bypassPermissions") return undefined;
  const rules = (["ask", "deny"] as const)
    .map((key) => [key, Array.isArray(permissions[key]) ? permissions[key].length : 0] as const)
    .filter(([, count]) => count > 0)
    .map(([key, count]) => `${count} ${key} rule${count === 1 ? "" : "s"}`);
  if (mode) rules.unshift(`default mode ${mode}`);
  return rules.length ? `${SETTINGS} permissions: ${rules.join(", ")}` : undefined;
}

/** Claude Code subagents, plus server names and permission shape from project settings. */
export const claudeCode: Adapter = {
  id: "claude-code",
  async detect(rootDir, options) {
    return (await (await open(rootDir, options)).files()).some((f) => f.endsWith(".md"));
  },
  async load(rootDir, options) {
    const fs = await open(rootDir, options);
    const diagnostics: string[] = [];

    // Allowlisted keys only. `env`, `args`, `headers` and hooks are never copied out.
    const settingsText = await fs.read(SETTINGS);
    const settings = settingsText ? asRecord(parseJson(settingsText, SETTINGS)) : {};
    const boundary = permissionBoundary(settings);
    const mcpText = await fs.read(MCP);
    const servers = mcpText ? Object.keys(asRecord(asRecord(parseJson(mcpText, MCP)).mcpServers)) : [];
    const disabled = Array.isArray(settings.disabledMcpjsonServers) ? settings.disabledMcpjsonServers : [];

    const agents: AgentSpec[] = [];
    for (const source of (await fs.files()).filter((f) => f.endsWith(".md"))) {
      const { data, body, lenient } = parseFrontmatter((await fs.read(source)) ?? "", source);
      const id = str(data.name);
      // Claude Code ignores files without a name, so notes and READMEs are not agents.
      if (!id) {
        diagnostics.push(`${source}: no \`name\` in frontmatter; not treated as an agent`);
        continue;
      }
      if (lenient) diagnostics.push(`${source}: frontmatter is not strict YAML; read line by line`);
      const governance = extractGovernance(body);
      const bypasses = str(data.permissionMode) === "bypassPermissions";
      const description = str(data.description);
      const status = str(data.status);
      agents.push({
        id,
        description,
        instructions: body,
        responsibilities: list(data.responsibilities),
        keywords: list(data.keywords),
        outputs: list(data.outputs),
        // The description is what makes Claude Code delegate to an agent; without one it never runs.
        triggers: list(data.triggers) ?? (description ? ["on-demand"] : []),
        tasks: list(data.tasks),
        routines: list(data.routines),
        status:
          data.enabled === false || data.disabled === true
            ? "disabled"
            : status && ["active", "paused", "disabled"].includes(status)
              ? (status as Status)
              : "active",
        owner: str(data.owner) ?? governance.owner,
        escalation: str(data.escalation) ?? governance.escalation,
        approval: str(data.approval) ?? governance.approval ?? (bypasses ? undefined : boundary),
        source,
        line: 1,
      });
    }

    return buildRoster("claude-code", {
      name: posix.basename(rootDir.replaceAll("\\", "/")),
      agents,
      integrations: servers.filter((s) => !disabled.includes(s)).map((name) => ({ name, source: MCP })),
      diagnostics: [...diagnostics, ...fs.skipped],
    });
  },
};
