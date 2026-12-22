import type { Report } from "../engine.js";
import { renderJson } from "./json.js";
import { renderMarkdown } from "./markdown.js";
import { renderSarif } from "./sarif.js";
import { renderTerminal } from "./terminal.js";

export const FORMATS = ["terminal", "md", "json", "sarif"] as const;
export type Format = (typeof FORMATS)[number];

export interface RenderOptions {
  /** Terminal format only. */
  color?: boolean;
  /** SARIF only: path from the repository root to the linted directory, so that file links resolve. */
  root?: string;
}

export function render(report: Report, format: Format, options: RenderOptions = {}): string {
  if (format === "json") return renderJson(report);
  if (format === "sarif") return renderSarif(report, options);
  return format === "md" ? renderMarkdown(report) : renderTerminal(report, options);
}

export { renderJson, renderMarkdown, renderSarif, renderTerminal };
