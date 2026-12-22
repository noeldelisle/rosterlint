import { intersect, jaccard, sentences, tokenize, truncate } from "../util/text.js";
import { agentsOf, listIds, type EntityRef, type Rule, type RuleFinding } from "./types.js";

/**
 * - `forbid`: never do it
 * - `approval`: only with a human's approval
 * - `allow`: may do it
 * - `unattended`: may do it without asking
 */
export type Stance = "forbid" | "approval" | "allow" | "unattended";

export interface Directive {
  stance: Stance;
  topics: string[];
  /** What the action applies to. Empty means "everything". */
  objects: Set<string>;
  words: Set<string>;
  text: string;
}

/** Risky actions worth comparing. The words matched here are removed before objects are compared. */
const TOPICS: [string, RegExp][] = [
  ["post", /\b(?:auto-?)?(?<!blog |slack |the |a )(?:post(?:s|ing|ed)?|publish(?:es|ing|ed)?|tweet(?:s|ing)?)\b(?!-)/gi],
  ["merge", /\b(?:auto-?)?merg(?:e|es|ing|ed)\b/gi],
  ["force-push", /\bforce[- ]?push(?:es|ing|ed)?\b/gi],
  ["push", /\b(?<!force[- ])(?:auto-?)?push(?:es|ing|ed)?\b/gi],
  ["deploy", /\b(?:auto-?)?(?:deploy(?:s|ing|ed)?|roll(?:s|ing)? out)\b/gi],
  ["delete", /\b(?:auto-?)?(?:delet(?:e|es|ing|ed)|drop(?:s|ping)?|purg(?:e|es|ing)|eras(?:e|es|ing))\b/gi],
  ["email", /\b(?:auto-?)?(?:send(?:s|ing)? (?:\w+ )?(?:e-?mails?|messages?|dms?)|(?:e-?mail|dm|contact|message)(?:s|ing)? (?=\w*\s?(?:customer|client|user|lead|prospect)))/gi],
  ["spend", /\b(?:auto-?)?(?:spend(?:s|ing)?|purchas(?:e|es|ing)|buy(?:s|ing)?|refund(?:s|ing)?|pay(?:s|ing)?)\b/gi],
];

const HUMAN_OK = "(?:approv\\w*|review\\w*|sign-?off|permission|confirm\\w*|consent|asking)";
const NEGATED =
  /\b(?:never|do not|don't|must not|mustn't|may not|cannot|can't|can not|should not|shouldn't|not allowed|not permitted|forbidden|prohibited|banned|no (?=auto))/i;
const WITHOUT_OK = new RegExp(`\\b(?:without|unless|until|before)\\b[^.;]{0,40}\\b${HUMAN_OK}\\b`, "i");
const BYPASS = new RegExp(
  `\\bwithout\\b[^.;]{0,30}\\b${HUMAN_OK}\\b|\\bno ${HUMAN_OK} (?:is )?(?:needed|required|necessary)\\b|\\b${HUMAN_OK} (?:is )?not (?:needed|required|necessary)\\b`,
  "i",
);
const NEEDS_OK = new RegExp(
  `\\b(?:requires?|needs?|only (?:after|with)|ask(?:s|ing)? (?:for|before)|wait(?:s|ing)? for|get|must (?:be|have))\\b[^.;]{0,40}\\b(?:${HUMAN_OK}|post\\w*|deploy\\w*|merg\\w*)\\b`,
  "i",
);
const AUTOMATIC = /\bauto(?:matically|nomously|-?(?=(?:post|publish|tweet|merg|push|deploy|delet|purg|send|email|refund|purchas)))|\bimmediately\b|\bunattended\b/i;
const PERMITTED = /\b(?:may|can|always|must|should|allowed|permitted|authorized|free to|ok to|okay to)\b/i;

/** Words that carry stance or that mean "anything", so they never narrow a directive's scope. */
const NOISE = tokenize(
  "never always must may can cannot don not allowed permitted forbidden prohibited authorized free ok okay should " +
    "without unless until before after approval approved approve review sign off signoff permission confirm confirmation " +
    "human explicit prior first asking ask require requires required needed get wait auto automatically autonomously " +
    "immediately unattended directly anything everything something any all message messages content update updates " +
    "result results output outputs under circumstances ever time ready soon",
);

export function parseDirective(sentence: string): Directive | undefined {
  const topics = TOPICS.filter(([, re]) => new RegExp(re.source, "i").test(sentence)).map(([name]) => name);
  const negated = NEGATED.test(sentence);
  const automatic = AUTOMATIC.test(sentence);

  let stance: Stance | undefined;
  if (negated) stance = WITHOUT_OK.test(sentence) || automatic ? "approval" : "forbid";
  else if (BYPASS.test(sentence)) stance = "unattended";
  else if (NEEDS_OK.test(sentence) || WITHOUT_OK.test(sentence)) stance = "approval";
  else if (automatic) stance = "unattended";
  else if (PERMITTED.test(sentence)) stance = "allow";
  // A bare imperative ("Merge green PRs") grants permission only if it opens with the action.
  else if (TOPICS.some(([, re]) => new RegExp(`^(?:${re.source})`, "i").test(sentence))) stance = "allow";
  if (!stance) return undefined;

  const words = new Set([...tokenize(sentence)].filter((w) => !NOISE.has(w)));
  const rest = TOPICS.reduce((text, [, re]) => text.replace(re, " "), sentence);
  const objects = new Set([...tokenize(rest)].filter((w) => !NOISE.has(w)));
  return { stance, topics, objects, words, text: sentence };
}

const LEAD = /^(?:(?:agents?|bots?|you|we|please)\s+)*(?:(?:must|should|may|can)\s+)?((?:(?:never|not|always|automatically|do not|don't|mustn't|cannot|can't|shouldn't)\s+)*)/i;

/**
 * Whether the text is an instruction about its topic ("Never push to main") and does not merely
 * mention it ("Ask before a release, which pushes to main"). Needed where most text is prose.
 */
export function isInstruction({ text, topics }: Directive): boolean {
  const [lead, adverb] = LEAD.exec(text) ?? ["", ""];
  if (!topics.length) return adverb !== "";
  const rest = text.slice(lead.length);
  return TOPICS.some(([name, re]) => topics.includes(name) && new RegExp(`^(?:${re.source})`, "i").test(rest));
}

/** One directive per clause, so "Post daily; never delete" yields two. */
export function parseDirectives(text: string): Directive[] {
  return sentences(text)
    .flatMap((s) => s.split(/;\s*|,?\s+but\s+|,\s+(?:and\s+)?(?=never\b|do not\b|don't\b)/i))
    .map((clause) => parseDirective(clause.trim()))
    .filter((d) => d !== undefined);
}

function stancesClash(a: Stance, b: Stance): boolean {
  const permits = (s: Stance) => s === "allow" || s === "unattended";
  return (
    (a === "forbid" && permits(b)) ||
    (b === "forbid" && permits(a)) ||
    (a === "approval" && b === "unattended") ||
    (b === "approval" && a === "unattended")
  );
}

/** `peers` are two different agents: they need a shared, named target before they contradict. */
export function conflicts(a: Directive, b: Directive, peers: boolean): boolean {
  if (!stancesClash(a.stance, b.stance)) return false;
  if (intersect(new Set(a.topics), new Set(b.topics)).length) {
    if (intersect(a.objects, b.objects).length) return true;
    return !peers && (a.objects.size === 0 || b.objects.size === 0);
  }
  if (a.topics.length || b.topics.length) return false;
  // Any other subject: the two rules must be nearly the same sentence.
  return intersect(a.words, b.words).length >= 2 && jaccard(a.words, b.words) >= 0.6;
}

export const ruleConflict: Rule = {
  id: "RL006",
  name: "rule-conflict",
  description: "Standing rules that contradict each other between fleet policy and agents, or between agents.",
  severity: "error",
  check({ roster }) {
    const policyDirectives = roster.policies.flatMap((p, i) =>
      parseDirectives(p.text).map((directive) => ({
        directive,
        ref: { kind: "policy", id: p.id, key: `policies[${i}]`, source: p.source, line: p.line } as EntityRef,
      })),
    );
    const agentDirectives = agentsOf(roster)
      .filter(({ item }) => item.status === "active")
      .flatMap(({ item, ref }) =>
        [item.description, item.instructions, ...item.rules]
          .flatMap(parseDirectives)
          .map((directive) => ({ directive, ref })),
      );
    const all = [...policyDirectives, ...agentDirectives];

    const byPair = new Map<string, { refs: EntityRef[]; evidence: Set<string> }>();
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const [a, b] = [all[i], all[j]];
        const peers = a.ref.kind === "agent" && b.ref.kind === "agent" && a.ref.key !== b.ref.key;
        if (!conflicts(a.directive, b.directive, peers)) continue;
        const key = `${a.ref.key}|${b.ref.key}`;
        const refs = a.ref.key === b.ref.key ? [a.ref] : [a.ref, b.ref];
        const entry = byPair.get(key) ?? { refs, evidence: new Set() };
        entry.evidence.add(`${a.ref.id}: "${truncate(a.directive.text)}" ✗ ${b.ref.id}: "${truncate(b.directive.text)}"`);
        byPair.set(key, entry);
      }
    }

    return [...byPair.values()].map(({ refs, evidence }): RuleFinding => {
      const policy = refs.find((r) => r.kind === "policy");
      const agent = refs.find((r) => r.kind === "agent");
      let message = `rules contradict each other: ${listIds(refs)}`;
      if (refs.length === 1) message = `${refs[0].kind} "${refs[0].id}" contradicts itself`;
      else if (policy && agent) message = `agent "${agent.id}" contradicts fleet policy "${policy.id}"`;
      return {
        message,
        entities: refs,
        action: "fix",
        evidence: [...evidence],
        suggestion: "Decide which rule wins and delete or rewrite the other.",
      };
    });
  },
};
