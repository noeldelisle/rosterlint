# Writing a rule

A rule is a pure function from a roster to findings. It must be deterministic: no clock, randomness,
disk, network or LLM.

```ts
import { agentsOf, type Rule } from "./types.js";

export const missingDescription: Rule = {
  id: "RL009",
  name: "missing-description",
  description: "Active agents without a description.",
  severity: "warn",
  check({ roster }) {
    return agentsOf(roster)
      .filter(({ item }) => item.status === "active" && !item.description)
      .map(({ ref }) => ({
        message: `agent "${ref.id}" has no description`,
        entities: [ref],
        action: "fix",
        suggestion: "Say in one sentence what the agent does.",
      }));
  },
};
```

## The finding

- **`entities`**: use the refs from `agentsOf` and `routinesOf`. They stay unique when ids do not.
- **`action`** drives the verdict:
  - `merge`: fold all the entities into the best-specified one.
  - `cut`: remove the **first** entity.
  - `fix`: keep it and edit it.
- **`evidence`**: the values or quotes that prove the finding. Redaction happens later, so quote
  freely.
- **`needsFullRoster`**: set it if registering more agents or routines could make the finding go
  away. The SDK then reports it from `guard.audit()` and not at registration.
- **`severity`**: set it to `"warn"` to report one finding below the rule's level, for example when a
  limit is close but not yet reached.

Refs carry the file and line for SARIF. The first entity is where code scanning shows the alert. If a
finding is about another line, pass `{ ...ref, line }`.

## Adding it to rosterlint

1. Put the rule in `src/rules/<name>.ts` and add it to `src/rules/index.ts`.
2. Add its id to `RuleOptions` in `src/rules/types.ts`, and to `RulesSchema` and `DEFAULTS` in
   `src/config.ts`. Use `Record<string, never>` and `ruleEntry({})` if it has no options.
3. Make `examples/bloated-fleet` trigger it, then update the snapshots and the output in the README.
4. Test what it flags **and** what it must leave alone. An error fails someone's CI, so prefer
   missing a doubtful case to flagging it.

To use a rule in your own project only, pass it as `extraRules` to `lintRoster` or
`createRosterGuard`.
