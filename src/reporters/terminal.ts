import pc from "picocolors";
import type { Decision, Report } from "../engine.js";
import { DECISIONS, plural, verdictNote } from "./shared.js";

export function renderTerminal(report: Report, options: { color?: boolean } = {}): string {
  const c = pc.createColors(options.color ?? pc.isColorSupported);
  const paint: Record<Decision, (s: string) => string> = { keep: c.green, merge: c.yellow, cut: c.red };
  const { summary: s } = report;
  const out: string[] = [];

  out.push(
    `${c.bold("rosterlint")} ${report.target ?? ""}`.trimEnd(),
    c.dim(`${plural(s.agents, "agent")}, ${plural(s.routines, "routine")}${report.adapters.length ? ` via ${report.adapters.join(", ")}` : ""}`),
    "",
  );

  const width = Math.max(0, ...report.verdicts.map((v) => v.id.length));
  for (const decision of DECISIONS) {
    const group = report.verdicts.filter((v) => v.verdict === decision);
    if (!group.length) continue;
    out.push(paint[decision](c.bold(`${decision.toUpperCase()} (${group.length})`)));
    for (const v of group) {
      const line = [v.id.padEnd(width), c.dim(v.kind.padEnd(7)), verdictNote(v), c.dim(v.rules.join(" "))];
      out.push(`  ${line.filter(Boolean).join("  ")}`.trimEnd());
    }
    out.push("");
  }

  if (report.findings.length) out.push(c.bold("FINDINGS"));
  for (const f of report.findings) {
    const badge = f.severity === "error" ? c.red("error") : c.yellow("warn ");
    out.push(`  ${badge} ${c.dim(`${f.ruleId}-${f.ruleName}`)}  ${f.message}`);
    for (const e of f.evidence) out.push(c.dim(`          ${e}`));
    out.push(`        ${c.cyan("→")} ${f.suggestion}`);
  }
  if (report.findings.length) out.push("");

  if (report.diagnostics.length) {
    out.push(c.bold("NOTES"), ...report.diagnostics.map((d) => c.dim(`  ${d}`)), "");
  }

  const totals = `${plural(s.errors, "error")}, ${plural(s.warnings, "warning")}`;
  const verdict = `keep ${s.keep} · merge ${s.merge} · cut ${s.cut}`;
  out.push(`${s.errors ? c.red(totals) : s.warnings ? c.yellow(totals) : c.green("No problems found")}  ${c.dim(verdict)}`);
  return `${out.join("\n")}\n`;
}
