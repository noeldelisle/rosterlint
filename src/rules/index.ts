import { deadOrStale } from "./dead-or-stale.js";
import { duplicateSchedule } from "./duplicate-schedule.js";
import { missingOwner } from "./missing-owner.js";
import { pollingBloat } from "./polling-bloat.js";
import { roleOverlap } from "./role-overlap.js";
import { ruleConflict } from "./rule-conflict.js";
import type { Rule } from "./types.js";

export const rules: readonly Rule[] = [
  roleOverlap,
  duplicateSchedule,
  pollingBloat,
  missingOwner,
  deadOrStale,
  ruleConflict,
];

export type * from "./types.js";
