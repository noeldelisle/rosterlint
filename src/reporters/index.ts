import type { Report } from "../engine.js";
import { renderJson } from "./json.js";
import { renderMarkdown } from "./markdown.js";
import { renderTerminal } from "./terminal.js";

export const FORMATS = ["terminal", "md", "json"] as const;
export type Format = (typeof FORMATS)[number];

export function render(report: Report, format: Format, options: { color?: boolean } = {}): string {
  if (format === "json") return renderJson(report);
  return format === "md" ? renderMarkdown(report) : renderTerminal(report, options);
}

export { renderJson, renderMarkdown, renderTerminal };
