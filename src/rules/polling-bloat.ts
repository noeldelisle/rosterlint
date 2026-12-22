import { formatMinutes, parseSchedule, pollingInterval } from "../util/schedule.js";
import { agentsOf, routinesOf, type Rule } from "./types.js";

export const pollingBloat: Rule = {
  id: "RL003",
  name: "polling-bloat",
  description: "Schedules that poll so often that an event trigger or a longer cadence would do better.",
  severity: "warn",
  check({ roster, options }) {
    const { minIntervalMinutes, allow } = options.RL003;
    const timers = [
      ...routinesOf(roster).map(({ item, ref }) => ({ ref, status: item.status, schedules: [item.schedule ?? ""] })),
      ...agentsOf(roster).map(({ item, ref }) => ({ ref, status: item.status, schedules: item.triggers })),
    ];
    return timers
      .filter((t) => t.status === "active" && !allow.includes(t.ref.id))
      .flatMap(({ ref, schedules }) =>
        schedules.flatMap((schedule) => {
          const every = pollingInterval(parseSchedule(schedule));
          if (every === undefined || every >= minIntervalMinutes) return [];
          return {
            message: `${ref.kind} "${ref.id}" polls every ${formatMinutes(every)} (minimum ${formatMinutes(minIntervalMinutes)})`,
            entities: [ref],
            action: "fix" as const,
            evidence: [`schedule: ${schedule}`, `up to ${Math.round(1440 / every)} runs a day`],
            suggestion: "Use an event trigger or webhook, or lengthen the interval.",
          };
        }),
      );
  },
};
