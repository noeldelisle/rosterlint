import type { Report } from "../engine.js";
import { DECISIONS, plural, rosterSize, SAVINGS_NOTE, savingsRows, verdictNote } from "./shared.js";

/** Roster text ends up in PR comments, so neutralize markup, HTML and @mentions. */
function esc(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/[\\`*_[\]|]/g, "\\$&")
    .replace(/@(?=\w)/g, "@\u200b");
}

export function renderMarkdown(report: Report): string {
  const { summary: s } = report;
  const out: string[] = [
    "# rosterlint report",
    "",
    ...(report.target ? [`**Target:** ${esc(report.target)}  `] : []),
    `**Roster:** ${rosterSize(report)}  `,
    `**Result:** ${plural(s.errors, "error")}, ${plural(s.warnings, "warning")}`,
    "",
    "| Keep | Merge | Cut |",
    "| ---: | ---: | ---: |",
    `| ${s.keep} | ${s.merge} | ${s.cut} |`,
    "",
  ];
  const savings = savingsRows(report);
  if (savings.length) {
    out.push("| Tokens if you apply this report | Now | After | Change |", "| --- | ---: | ---: | ---: |");
    for (const r of savings) out.push(`| ${r.label} | ${r.before} | ${r.after} | ${r.change} |`);
    out.push("", SAVINGS_NOTE, "");
  }
  for (const decision of DECISIONS) {
    const group = report.verdicts.filter((v) => v.verdict === decision);
    if (!group.length) continue;
    out.push(`## ${decision[0].toUpperCase()}${decision.slice(1)}`, "", "| Name | Kind | Action | Rules |", "| --- | --- | --- | --- |");
    for (const v of group) out.push(`| ${esc(v.id)} | ${v.kind} | ${esc(verdictNote(v)) || "–"} | ${v.rules.join(", ") || "–"} |`);
    out.push("");
  }
  if (report.findings.length) {
    out.push("## Findings", "");
    for (const f of report.findings) {
      out.push(`- **${f.severity}** \`${f.ruleId}-${f.ruleName}\`: ${esc(f.message)}`);
      for (const e of f.evidence) out.push(`  - ${esc(e)}`);
      out.push(`  - **Fix:** ${esc(f.suggestion)}`);
    }
    out.push("");
  }
  if (report.diagnostics.length) out.push("## Notes", "", ...report.diagnostics.map((d) => `- ${esc(d)}`), "");
  return out.join("\n");
}
