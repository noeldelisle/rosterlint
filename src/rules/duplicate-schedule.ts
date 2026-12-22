import type { Routine } from "../schema/roster.js";
import { connectedGroups, type Edge } from "../util/groups.js";
import { firesWithin, formatMinutes, parseSchedule } from "../util/schedule.js";
import { intersect, jaccard, normalizeTarget, targetSet, tokenize } from "../util/text.js";
import { listIds, routinesOf, type Rule } from "./types.js";

const DIGEST = /\b(digest|summar(y|ies|ize\w*)|brief(ing)?|recap|round-?up|report|stand-?up|newsletter)\b/i;

export const duplicateSchedule: Rule = {
  id: "RL002",
  name: "duplicate-schedule",
  description: "Routines that read the same source, or deliver the same digest, at about the same time.",
  severity: "error",
  check({ roster, options }) {
    const window = options.RL002.windowMinutes;
    const routines = routinesOf(roster).filter(({ item }) => item.status === "active");
    const text = (r: Routine) => `${r.name ?? r.id} ${r.description}`;
    const facts = routines.map(({ item }) => ({
      sources: targetSet(item.sources),
      outputs: targetSet(item.outputs),
      words: tokenize(text(item)),
      digest: DIGEST.test(text(item)),
      schedule: parseSchedule(item.schedule ?? ""),
      trigger: item.trigger && normalizeTarget(item.trigger),
    }));

    const edges: Edge<string[]>[] = [];
    for (let a = 0; a < routines.length; a++) {
      for (let b = a + 1; b < routines.length; b++) {
        const [x, y] = [facts[a], facts[b]];
        const sameEvent = x.trigger !== undefined && x.trigger === y.trigger;
        if (!sameEvent && !firesWithin(x.schedule, y.schedule, window)) continue;
        const why: string[] = [];
        if (routines[a].item.id === routines[b].item.id) why.push("same id declared twice");
        const sources = intersect(x.sources, y.sources);
        if (sources.length) why.push(`same source: ${sources.join(", ")}`);
        const outputs = intersect(x.outputs, y.outputs);
        if (outputs.length && ((x.digest && y.digest) || jaccard(x.words, y.words) >= 0.5)) {
          why.push(`duplicate delivery to ${outputs.join(", ")}`);
        }
        if (why.length) edges.push({ a, b, evidence: why });
      }
    }

    return connectedGroups(routines.length, edges).map((group) => {
      const members = group.members.map((i) => routines[i]);
      const when = members.map(({ item }) => `${item.id}: ${item.schedule ?? item.trigger}`);
      return {
        message: `${members.length} routines duplicate each other within ${formatMinutes(window)}: ${listIds(members.map((m) => m.ref))}`,
        entities: members.map((m) => m.ref),
        action: "merge" as const,
        evidence: [
          ...when,
          ...group.edges.map((e) => `${routines[e.a].ref.id} ↔ ${routines[e.b].ref.id}: ${e.evidence.join("; ")}`),
        ],
        suggestion: "Keep one routine and have it deliver to everyone who needs the result.",
      };
    });
  },
};
