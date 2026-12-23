import { loadRoster, locateRoster } from "./adapters/index.js";
import { loadConfig } from "./config.js";
import { exitCodeFor, lintRoster, type Report } from "./engine.js";

export interface AuditOptions {
  /** Adapter id. Default: the one in the config, or all that match. */
  adapter?: string;
  /** Explicit config file. Default: the first one found next to the roster. */
  config?: string;
  /** Default: what the config says. */
  strict?: boolean;
}

export interface Audit {
  report: Report;
  rootDir: string;
  exitCode: 0 | 1 | 2;
}

/** Everything between a path and a report. The CLI and the MCP server share it, so they cannot disagree. */
export async function auditPath(path: string, options: AuditOptions = {}): Promise<Audit> {
  const { rootDir } = await locateRoster(path);
  const config = await loadConfig(rootDir, options.config);
  const roster = await loadRoster(path, { adapter: options.adapter ?? config.adapter, ignore: config.ignore });
  const report = lintRoster(roster, { config, target: path });
  return { report, rootDir, exitCode: exitCodeFor(report, options.strict ?? config.strict) };
}
