import { deadOrStale } from "./dead-or-stale.js";
import { duplicateSchedule } from "./duplicate-schedule.js";
import { instructionShadowing } from "./instruction-shadowing.js";
import { instructionSizeCap } from "./instruction-size-cap.js";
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
  instructionShadowing,
  instructionSizeCap,
];

export type * from "./types.js";
