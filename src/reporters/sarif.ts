import type { Report } from "../engine.js";
import { rules } from "../rules/index.js";
import type { EntityRef, Finding } from "../rules/types.js";

const HOME = "https://github.com/noeldelisle/rosterlint";
const LEVEL = { error: "error", warn: "warning" } as const;

const title = (name: string) => `${name[0].toUpperCase()}${name.slice(1).replaceAll("-", " ")}`;

/** SARIF renders `[text](target)` in messages as a link, and roster text must not be able to add one. */
const plain = (text: string) => text.replace(/\]\(/g, "] (");

function physicalLocation(ref: EntityRef, root: string | undefined) {
  if (!ref.source) return undefined;
  const path = [root, ref.source].filter(Boolean).join("/");
  return {
    artifactLocation: { uri: path.split("/").map(encodeURIComponent).join("/") },
    ...(ref.line ? { region: { startLine: ref.line } } : {}),
  };
}

function toResult(finding: Finding, ruleIndex: number, root: string | undefined) {
  // Code scanning annotates the first location only. For a policy conflict, that is the agent.
  const located = [...finding.entities]
    .sort((a, b) => Number(a.kind === "policy") - Number(b.kind === "policy"))
    .flatMap((ref) => {
      const location = physicalLocation(ref, root);
      return location ? [{ ref, location }] : [];
    });
  const [primary, ...related] = located;
  return {
    ruleId: finding.ruleId,
    ruleIndex,
    level: LEVEL[finding.severity],
    message: { text: plain([finding.message, ...finding.evidence, `Fix: ${finding.suggestion}`].join("\n")) },
    locations: primary ? [{ physicalLocation: primary.location }] : [],
    ...(related.length
      ? {
          relatedLocations: related.map(({ ref, location }, id) => ({
            id,
            message: { text: plain(`${ref.kind} "${ref.id}"`) },
            physicalLocation: location,
          })),
        }
      : {}),
  };
}

/** SARIF 2.1.0, with the properties that GitHub code scanning needs. */
export function renderSarif(report: Report, options: { root?: string } = {}): string {
  const descriptors = rules.map(({ id, name, description, severity }) => ({ id, name, description, severity }));
  // Rules passed as `extraRules` are known only by their findings.
  for (const f of report.findings) {
    if (descriptors.some((d) => d.id === f.ruleId)) continue;
    descriptors.push({ id: f.ruleId, name: f.ruleName, description: f.ruleName, severity: f.severity });
  }
  const log = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "rosterlint",
            version: report.version,
            semanticVersion: report.version,
            informationUri: HOME,
            rules: descriptors.map(({ id, name, description, severity }) => ({
              id,
              name,
              shortDescription: { text: title(name) },
              fullDescription: { text: description },
              help: { text: `${description} See ${HOME}#rules` },
              helpUri: `${HOME}#rules`,
              defaultConfiguration: { level: LEVEL[severity] },
            })),
          },
        },
        invocations: [
          {
            executionSuccessful: true,
            toolExecutionNotifications: report.diagnostics.map((text) => ({ level: "note", message: { text: plain(text) } })),
          },
        ],
        results: report.findings.map((f) => toResult(f, descriptors.findIndex((d) => d.id === f.ruleId), options.root)),
      },
    ],
  };
  return `${JSON.stringify(log, null, 2)}\n`;
}
