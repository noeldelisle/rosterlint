import type { Agent } from "../schema/roster.js";
import { connectedGroups, type Edge } from "../util/groups.js";
import { intersect, jaccard, normalizeTarget, targetSet, tokenize } from "../util/text.js";
import { agentsOf, listIds, type Rule } from "./types.js";

/** Below this many meaningful words a similarity score is noise. */
const MIN_SHARED_WORDS = 3;

interface Profile {
  words: Set<string>;
  keywords: Set<string>;
  outputs: Set<string>;
}

export const roleOverlap: Rule = {
  id: "RL001",
  name: "role-overlap",
  description: "Agents with overlapping responsibilities or keywords, or writing to the same output.",
  severity: "error",
  check({ roster, options }) {
    const { similarity, allowSharedOutputs } = options.RL001;
    const allowed = new Set(allowSharedOutputs.map(normalizeTarget));
    const agents = agentsOf(roster).filter(({ item }) => item.status === "active");

    const profile = (agent: Agent): Profile => {
      const explicit = [...agent.responsibilities, ...agent.keywords];
      const routines = roster.routines.filter(
        (r) => r.status === "active" && (r.agent === agent.id || agent.routines.includes(r.id)),
      );
      return {
        words: tokenize((explicit.length ? explicit : [agent.name ?? agent.id, agent.description]).join(" ")),
        keywords: new Set(agent.keywords.map((k) => k.toLowerCase())),
        outputs: targetSet([...agent.outputs, ...routines.flatMap((r) => r.outputs)]),
      };
    };
    const profiles = agents.map(({ item }) => profile(item));

    const edges: Edge<string[]>[] = [];
    for (let a = 0; a < agents.length; a++) {
      for (let b = a + 1; b < agents.length; b++) {
        const [x, y] = [profiles[a], profiles[b]];
        const why: string[] = [];
        if (agents[a].item.id === agents[b].item.id) why.push("same id declared twice");
        const words = intersect(x.words, y.words);
        const score = jaccard(x.words, y.words);
        const keywords = intersect(x.keywords, y.keywords);
        if (words.length >= MIN_SHARED_WORDS && score >= similarity) {
          why.push(`${Math.round(score * 100)}% role similarity`);
        } else if (keywords.length >= 2 && keywords.length * 2 >= Math.min(x.keywords.size, y.keywords.size)) {
          why.push(`shared keywords: ${keywords.join(", ")}`);
        }
        const outputs = intersect(x.outputs, y.outputs).filter((o) => !allowed.has(o));
        if (outputs.length) why.push(`same output: ${outputs.join(", ")}`);
        if (why.length) edges.push({ a, b, evidence: why });
      }
    }

    return connectedGroups(agents.length, edges).map((group) => {
      const refs = group.members.map((i) => agents[i].ref);
      return {
        message: `${refs.length} agents overlap: ${listIds(refs)}`,
        entities: refs,
        action: "merge" as const,
        evidence: group.edges.map((e) => `${agents[e.a].ref.id} ↔ ${agents[e.b].ref.id}: ${e.evidence.join("; ")}`),
        suggestion: "Merge them into one agent, or give each a distinct job and output.",
      };
    });
  },
};
