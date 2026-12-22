import { escapeRegExp, sentences, truncate } from "../util/text.js";
import { agentsOf, routinesOf, type Rule, type RuleFinding } from "./types.js";

const OFF = "paused|disabled|deprecated|retired|inactive|decommissioned|on hold|turned off|switched off";

/** Wording by which an entity calls itself off. "Cleans up deprecated APIs" must not match. */
const SAYS_OFF = [
  new RegExp(`^(?:${OFF})\\b(?=\\s*(?:[-:–—.,;(!]|$)|\\s+(?:since|until|for now|as of|pending)\\b)`, "i"),
  new RegExp(`[[(](?:${OFF})[\\])]`, "i"),
  new RegExp(`\\b(?:this|the) (?:agent|bot|routine|job|cron|schedule) (?:is|was|has been)(?: \\w+)? (?:${OFF})\\b`, "i"),
  new RegExp(`^(?:it is |it's |is )?(?:currently|temporarily|now) (?:${OFF})\\b`, "i"),
  /^(?:do not use|no longer (?:used|active|running|needed|maintained))\b/i,
];
const SAYS_ON = [
  /^(?:it is |it's |is )?(?:currently |now |still )?(?:active|live|running|enabled)\b(?=\s*(?:[-:–—.,;(!]|$)|\s+(?:and|in|every|daily|on)\b)/i,
  /\b(?:this|the) (?:agent|bot|routine|job|cron|schedule) (?:is|remains)(?: \w+)? (?:active|live|running|enabled)\b/i,
  /^runs (?:every|daily|hourly|weekly|nightly|on)\b/i,
];

const firstMatch = (text: string, patterns: RegExp[]) =>
  sentences(text).find((s) => patterns.some((p) => p.test(s)));

export const deadOrStale: Rule = {
  id: "RL005",
  name: "dead-or-stale",
  description: "Paused routines still in use, status that contradicts the description, and agents with nothing to do.",
  severity: "warn",
  check({ roster }) {
    const findings: RuleFinding[] = [];
    const agents = agentsOf(roster);
    const routines = routinesOf(roster);
    const active = agents.filter((a) => a.item.status === "active");

    for (const { item, ref } of routines) {
      if (item.status !== "active") {
        // The id as a whole word, in a sentence that does not already say the routine is off.
        const mention = new RegExp(`(?<![\\w-])${escapeRegExp(item.id)}(?![\\w-])`, "i");
        const mentioned = (text: string) =>
          sentences(text).some((s) => mention.test(s) && !new RegExp(`\\b(${OFF}|disable|pause|not)\\b`, "i").test(s));
        const users = active.filter(
          ({ item: a }) =>
            a.routines.includes(item.id) ||
            [...a.tasks, ...a.triggers, ...a.rules, a.description, a.instructions].some(mentioned),
        );
        if (users.length) {
          findings.push({
            message: `routine "${item.id}" is ${item.status} but still referenced by ${users.map((u) => `"${u.item.id}"`).join(", ")}`,
            entities: [ref, ...users.map((u) => u.ref)],
            action: "cut",
            suggestion: "Remove the routine and the references to it, or re-enable it.",
          });
        }
      } else if (item.agent) {
        const owners = agents.filter((a) => a.item.id === item.agent);
        if (!owners.length) {
          findings.push({
            message: `routine "${item.id}" runs agent "${item.agent}", which is not in the roster`,
            entities: [ref],
            action: "cut",
            suggestion: "Point the routine at an existing agent or remove it.",
            needsFullRoster: true,
          });
        } else if (owners.every((a) => a.item.status !== "active")) {
          findings.push({
            message: `routine "${item.id}" is active but its agent "${item.agent}" is ${owners[0].item.status}`,
            entities: [ref, ...owners.map((a) => a.ref)],
            action: "cut",
            suggestion: "Remove the routine or reactivate the agent.",
          });
        }
      }
    }

    for (const { item, ref } of [...agents, ...routines]) {
      const off = firstMatch(item.description, SAYS_OFF);
      const on = firstMatch(item.description, SAYS_ON);
      const quote = item.status === "active" ? off : (on ?? undefined);
      // Text that says both is wrong whatever the status is.
      const both = off !== undefined && on !== undefined && off !== on;
      if (!quote && !both) continue;
      findings.push({
        message: both
          ? `${ref.kind} "${item.id}" describes itself as both on and off`
          : `${ref.kind} "${item.id}" is ${item.status} but its description says otherwise`,
        entities: [ref],
        action: "fix",
        evidence: (both ? [off, on] : [quote!]).map((s) => `"${truncate(s)}"`),
        suggestion: "Make the status and the description agree.",
      });
    }

    for (const { item, ref } of active) {
      const hasWork =
        item.triggers.length > 0 ||
        item.tasks.length > 0 ||
        item.routines.length > 0 ||
        roster.routines.some((r) => r.agent === item.id);
      if (hasWork) continue;
      findings.push({
        message: `agent "${item.id}" has no triggers, tasks or routines`,
        entities: [ref],
        action: "cut",
        suggestion: "Remove it, or give it a trigger or task.",
        needsFullRoster: true,
      });
    }
    return findings;
  },
};
