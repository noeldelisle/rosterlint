import { agentsOf, routinesOf, type Rule } from "./types.js";

const LABELS = { owner: "owner", escalation: "escalation target", approval: "approval boundary" } as const;
const PLACEHOLDER = /^(tbd|todo|none|n\/?a|unknown|nobody|unassigned|null|-|\?+)$/i;

const isSet = (value: string | undefined) => value !== undefined && !PLACEHOLDER.test(value.trim());

export const missingOwner: Rule = {
  id: "RL004",
  name: "missing-owner",
  description: "Agents or routines without an explicit owner, escalation target or approval boundary.",
  severity: "warn",
  check({ roster, options }) {
    const entries = [
      ...agentsOf(roster).map(({ item, ref }) => ({ item, ref, parent: undefined })),
      ...routinesOf(roster).map(({ item, ref }) => ({
        item,
        ref,
        // A routine answers to whoever its agent answers to.
        parent: roster.agents.find((a) => a.id === item.agent || a.routines.includes(item.id)),
      })),
    ];
    return entries
      .filter(({ item }) => item.status !== "disabled")
      .flatMap(({ item, ref, parent }) => {
        const missing = options.RL004.require.filter((f) => !isSet(item[f]) && !isSet(parent?.[f]));
        if (!missing.length) return [];
        return {
          message: `${ref.kind} "${ref.id}" has no ${missing.map((f) => LABELS[f]).join(", ")}`,
          entities: [ref],
          action: "fix" as const,
          suggestion: `Set ${missing.map((f) => `\`${f}\``).join(", ")}.`,
          // A routine may be registered before the agent it inherits from.
          needsFullRoster: ref.kind === "routine" && !parent,
        };
      });
  },
};
