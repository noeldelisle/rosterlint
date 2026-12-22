const MASK = "[REDACTED]";

const PATTERNS: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, MASK],
  [/\bsk-[A-Za-z0-9_-]{16,}/g, MASK],
  [/\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}/g, MASK],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, MASK],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/g, MASK],
  [/\bglpat-[A-Za-z0-9_-]{16,}/g, MASK],
  [/\bnpm_[A-Za-z0-9]{30,}/g, MASK],
  [/\bxox[abeoprs]-[A-Za-z0-9-]{10,}/g, MASK],
  [/\bxapp-[A-Za-z0-9-]{10,}/g, MASK],
  [/hooks\.slack\.com\/(?:services|workflows)\/[A-Za-z0-9/_-]+/g, `hooks.slack.com/${MASK}`],
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, MASK],
  [/\bAIza[A-Za-z0-9_-]{30,}/g, MASK],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, MASK],
  [/(\bbearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, `$1${MASK}`],
  [/(:\/\/[^\s/:@]+:)[^\s/@]+(?=@)/g, `$1${MASK}`],
  [
    /(\b[\w-]*(?:api[_-]?key|secret|token|password|passwd|private[_-]?key)\b["']?\s*[:=]\s*["']?)(?!\[REDACTED\])[^\s"',;]{6,}/gi,
    `$1${MASK}`,
  ],
];

/** Masks strings that look like credentials. Best effort: a safety net, not a secret scanner. */
export function redact(text: string): string {
  return PATTERNS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);
}

/** Roster text is untrusted: drop control characters so a name cannot drive the terminal. */
export function sanitize(text: string): string {
  // eslint-disable-next-line no-control-regex
  return redact(text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ""));
}

export function sanitizeDeep<T>(value: T): T {
  if (typeof value === "string") return sanitize(value) as T;
  if (Array.isArray(value)) return value.map(sanitizeDeep) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, sanitizeDeep(v)])) as T;
  }
  return value;
}
