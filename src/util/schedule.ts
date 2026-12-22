const DAY = 1440;
const WEEK = 7 * DAY;

export type Schedule =
  | {
      kind: "fixed";
      /** Fire times as minutes since Sunday 00:00, sorted. */
      fires: number[];
      /** Day-of-month / month restrictions, `null` when unrestricted. */
      dom: Set<number> | null;
      months: Set<number> | null;
    }
  /** Repeats every N minutes with no known starting point. */
  | { kind: "interval"; every: number }
  | { kind: "unknown" };

const UNKNOWN: Schedule = { kind: "unknown" };
const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH_NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MACROS: Record<string, string> = {
  "@hourly": "0 * * * *",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@weekly": "0 0 * * 0",
  "@monthly": "0 0 1 * *",
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
};

function field(spec: string, min: number, max: number, names: string[] = [], base = 0): Set<number> | undefined {
  const value = (raw: string): number => {
    const named = names.indexOf(raw.toLowerCase());
    if (named >= 0) return named + base;
    return /^\d+$/.test(raw) ? Number(raw) : NaN;
  };
  const out = new Set<number>();
  for (const part of spec.split(",")) {
    const [range, stepText, extra] = part.split("/");
    const step = stepText === undefined ? 1 : Number(stepText);
    if (extra !== undefined || !Number.isInteger(step) || step < 1) return undefined;
    let lo: number;
    let hi: number;
    if (range === "*" || range === "?") [lo, hi] = [min, max];
    else {
      const [from, to, more] = range.split("-");
      if (more !== undefined) return undefined;
      lo = value(from);
      hi = to !== undefined ? value(to) : stepText !== undefined ? max : lo;
    }
    if (!(lo >= min && hi <= max && lo <= hi)) return undefined;
    for (let v = lo; v <= hi; v += step) out.add(v);
  }
  return out;
}

const isAny = (spec: string) => spec === "*" || spec === "?";

function parseCron(parts: string[]): Schedule {
  const [minSpec, hourSpec, domSpec, monthSpec, dowSpec] = parts;
  const minutes = field(minSpec, 0, 59);
  const hours = field(hourSpec, 0, 23);
  const dom = field(domSpec, 1, 31);
  const months = field(monthSpec, 1, 12, MONTH_NAMES, 1);
  const dow = field(dowSpec, 0, 7, DAY_NAMES);
  if (!minutes || !hours || !dom || !months || !dow) return UNKNOWN;
  if (dow.has(7)) dow.add(0);
  // When both day fields are restricted cron fires if either matches, so neither one limits it here.
  const useDow = !isAny(dowSpec) && isAny(domSpec);
  const useDom = !isAny(domSpec) && isAny(dowSpec);
  const fires: number[] = [];
  for (let d = 0; d < 7; d++) {
    if (useDow && !dow.has(d)) continue;
    for (const h of hours) for (const m of minutes) fires.push(d * DAY + h * 60 + m);
  }
  return {
    kind: "fixed",
    fires: fires.sort((a, b) => a - b),
    dom: useDom ? dom : null,
    months: isAny(monthSpec) ? null : months,
  };
}

const UNIT_MINUTES: [RegExp, number][] = [
  [/^s(ec(ond)?s?)?$/, 1 / 60],
  [/^m(in(ute)?s?)?$/, 1],
  [/^h((ou)?rs?)?$/, 60],
  [/^d(ays?)?$/, DAY],
  [/^w(eeks?)?$/, WEEK],
];

function parsePhrase(text: string): Schedule {
  const interval = /^(?:every\s+)?(?:(\d+(?:\.\d+)?)\s*)?([a-z]+)$/.exec(text);
  if (interval && (interval[1] || text.startsWith("every"))) {
    const unit = UNIT_MINUTES.find(([re]) => re.test(interval[2]));
    const every = Number(interval[1] ?? 1) * (unit?.[1] ?? NaN);
    if (every > 0) return { kind: "interval", every };
  }
  if (text === "hourly") return { kind: "interval", every: 60 };

  const calendar = /^(?:every\s+|on\s+)?([a-z]+)(?:\s+(?:at\s+|@\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?$/.exec(text);
  if (!calendar) return UNKNOWN;
  const [, word, hourText, minuteText, meridiem] = calendar;
  let days: number[];
  const named = DAY_NAMES.findIndex((d) => new RegExp(`^${d}(s|nes|rs|ur|urs)?(day)?s?$`).test(word));
  if (word === "daily" || word === "day" || word === "nightly" || word === "night") days = [0, 1, 2, 3, 4, 5, 6];
  else if (/^weekdays?$/.test(word)) days = [1, 2, 3, 4, 5];
  else if (/^weekends?$/.test(word)) days = [0, 6];
  else if (named >= 0) days = [named];
  else if (word === "weekly" && !hourText) return { kind: "interval", every: WEEK };
  else if (word === "monthly" && !hourText) return { kind: "interval", every: 30 * DAY };
  else return UNKNOWN;
  if (!hourText) return { kind: "interval", every: days.length === 1 ? WEEK : DAY };
  let hour = Number(hourText);
  if (meridiem) hour = (hour % 12) + (meridiem === "pm" ? 12 : 0);
  const minute = Number(minuteText ?? 0);
  if (hour > 23 || minute > 59) return UNKNOWN;
  return { kind: "fixed", fires: days.map((d) => d * DAY + hour * 60 + minute), dom: null, months: null };
}

/** Understands 5/6-field cron, `@daily` macros, `cron(...)`/`rate(...)` and simple English phrases. */
export function parseSchedule(input: string): Schedule {
  let text = input.trim().replace(/^(cron|schedule)\s*:\s*/i, "");
  const wrapped = /^(cron|rate)\((.*)\)$/i.exec(text);
  if (wrapped) text = wrapped[2].trim();
  text = MACROS[text.toLowerCase()] ?? text;
  const parts = text.split(/\s+/);
  const cronLike = parts.length >= 5 && /^[\d*?]/.test(parts[0]);
  if (cronLike && parts.length === 5) return parseCron(parts);
  if (cronLike && parts.length === 6) {
    if (wrapped) return parseCron(parts.slice(0, 5)); // AWS style: trailing year field.
    const seconds = /^\*(?:\/(\d+))?$/.exec(parts[0]);
    if (seconds) return { kind: "interval", every: Number(seconds[1] ?? 1) / 60 };
    return parseCron(parts.slice(1));
  }
  return parsePhrase(text.toLowerCase());
}

/** Minutes between consecutive runs if the schedule polls through the day, else `undefined`. */
export function pollingInterval(schedule: Schedule): number | undefined {
  if (schedule.kind === "interval") return schedule.every;
  if (schedule.kind === "unknown") return undefined;
  const firstDay = Math.floor(schedule.fires[0] / DAY);
  const day = schedule.fires.filter((f) => Math.floor(f / DAY) === firstDay);
  // A few fixed runs a day (09:00 and 10:00) are a timetable, not a polling loop.
  if (day.length < 4) return undefined;
  const gaps = day.slice(1).map((f, i) => f - day[i]).sort((a, b) => a - b);
  return gaps[Math.floor(gaps.length / 2)];
}

/** Average runs in a 30-day month, or 0 if the schedule is not understood. */
export function runsPerMonth(schedule: Schedule): number {
  if (schedule.kind === "unknown") return 0;
  if (schedule.kind === "interval") return (30 * DAY) / schedule.every;
  const { fires, dom, months } = schedule;
  return (fires.length / 7) * 30 * (dom ? dom.size / 30 : 1) * (months ? months.size / 12 : 1);
}

const setsMeet = (a: Set<number> | null, b: Set<number> | null) => !a || !b || [...a].some((x) => b.has(x));

/** Whether two schedules can fire within `window` minutes of each other. */
export function firesWithin(a: Schedule, b: Schedule, window: number): boolean {
  if (a.kind === "unknown" || b.kind === "unknown") return false;
  if (a.kind === "interval" && b.kind === "interval") {
    return a.every === b.every || Math.min(a.every, b.every) / 2 <= window;
  }
  if (a.kind === "interval") return a.every / 2 <= window;
  if (b.kind === "interval") return b.every / 2 <= window;
  if (!setsMeet(a.dom, b.dom) || !setsMeet(a.months, b.months)) return false;
  // Both lists are sorted, so walk them together; the extra copies cover the Saturday-Sunday wrap.
  const others = [...b.fires.map((f) => f - WEEK), ...b.fires, ...b.fires.map((f) => f + WEEK)];
  let i = 0;
  return a.fires.some((x) => {
    while (others[i] < x - window) i++;
    return others[i] <= x + window;
  });
}

export function formatMinutes(minutes: number): string {
  if (minutes < 1) return `${Math.round(minutes * 60)}s`;
  if (minutes % DAY === 0) return `${minutes / DAY}d`;
  if (minutes % 60 === 0) return `${minutes / 60}h`;
  return minutes > 60 ? `${Math.floor(minutes / 60)}h${Math.round(minutes % 60)}m` : `${Math.round(minutes)}m`;
}
