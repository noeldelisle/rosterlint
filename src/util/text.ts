const STOPWORDS = new Set(
  (
    "a an and any are as at be been by do does for from has have how if in into is it its of on or our " +
    "over per so such than that the their them then these they this those to up via was were what when " +
    "where which while who will with you your all each every other new also only not no " +
    // Words that describe agents in general and so say nothing about one agent's job.
    "agent agents bot bots assistant use used uses using user users should must can may proactively " +
    "expert specialist helper help helps responsible handle handles task tasks job jobs work works " +
    "run runs need needs make makes sure"
  ).split(" "),
);

/** Deliberately crude suffix stripping, so `reviews`, `reviewer` and `reviewing` compare equal. */
export function stem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && w.endsWith("es")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  for (const suffix of ["ing", "er", "ed"]) {
    if (w.length - suffix.length >= 4 && w.endsWith(suffix)) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  return w.length > 4 && w.endsWith("e") ? w.slice(0, -1) : w;
}

export function tokenize(text: string): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(words.filter((w) => w.length > 1 && !STOPWORDS.has(w)).map(stem));
}

export function intersect<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): T[] {
  return [...a].filter((x) => b.has(x));
}

export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  const shared = intersect(a, b).length;
  return shared / (a.size + b.size - shared);
}

/** Canonical form of a channel, repo or feed, so cosmetic differences do not hide a match. */
export function normalizeTarget(target: string): string {
  return target
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/^github\.com\//, "")
    .replace(/^(slack|github|repo|channel):\s*/, "")
    .replace(/\/+$/, "")
    .replace(/\.git$/, "");
}

export function targetSet(targets: readonly string[]): Set<string> {
  return new Set(targets.map(normalizeTarget).filter(Boolean));
}

/** Splits prose or markdown into sentence-sized pieces. Fenced code is dropped. */
export function sentences(text: string): string[] {
  return text
    .replace(/^\s*(```|~~~)[\s\S]*?^\s*\1.*$/gm, "\n")
    .split(/\n+|(?<=[.!?;])\s+/)
    .map((s) => s.replace(/^\s*(?:[-*+>]|\d+[.)]|#+)\s+/, "").replace(/[*_`]{1,3}/g, "").trim())
    .filter(Boolean);
}

export const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export function truncate(text: string, max = 140): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
