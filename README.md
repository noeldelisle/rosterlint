# rosterlint

ESLint for agent fleets. `rosterlint` reads the files that define your agents and routines, finds
duplicate jobs, ownerless bots, runaway polling and contradictory rules, and tells you what to
**keep, merge or cut**.

It runs locally, needs no account, makes no network calls and uses no LLM. The same input always
gives the same report.

## Quickstart

```sh
npx rosterlint .
```

rosterlint is not on npm yet. Until it is, run it from a clone:

```sh
npm install && npm run build
node dist/cli.js examples/bloated-fleet
```

The example is a 12-bot fleet that trips every rule. Shortened output:

```text
KEEP (11)
  pr-reviewer            agent    absorbs code-critic, security-reviewer  RL001
  morning-standup        routine  absorbs overnight-digest  RL002
  invoice-matcher        agent
  ...

MERGE (4)
  code-critic            agent    into pr-reviewer  RL001 RL004
  overnight-digest       routine  into morning-standup  RL002 RL004
  ...

CUT (2)
  onboarding-buddy       agent    RL005
  weekly-metrics-export  routine  RL005

FINDINGS
  error RL006-rule-conflict  agent "release-captain" contradicts fleet policy "protect-main"
          protect-main: "Never push to main." ✗ release-captain: "Push version bumps to main once CI is green."
        → Decide which rule wins and delete or rewrite the other.
  ...

5 errors, 9 warnings  keep 11 · merge 4 · cut 2
```

## Rules

| Rule | Level | Catches |
| --- | --- | --- |
| `RL001-role-overlap` | error | Agents with overlapping roles or keywords, or writing to the same output |
| `RL002-duplicate-schedule` | error | Routines reading the same source, or sending the same digest, within a time window |
| `RL003-polling-bloat` | warn | Polling more often than every 2 hours |
| `RL004-missing-owner` | warn | No owner, escalation target or approval boundary |
| `RL005-dead-or-stale` | warn | Paused routines still in use, status that contradicts the description, agents with nothing to do |
| `RL006-rule-conflict` | error | Rules that contradict each other between fleet policy and agents, or between agents |

RL001 and RL006 compare words, not meaning. They can miss a paraphrase, so treat a clean report as
a good sign and not as proof.

## What it reads

| Adapter | Files |
| --- | --- |
| `generic-yaml` | `roster.yaml`, `roster.yml` or `roster.json` |
| `claude-code` | `.claude/agents/**/*.md`, plus selected keys from `.mcp.json` and `.claude/settings.json` |
| `agents-md` | `AGENTS.md` and `routines/*.{yaml,yml,json}` |

Every adapter that finds its files contributes to one combined roster, so overlaps between providers
show up too. Use `--adapter <id>` to pick just one.

A minimal `roster.yaml`:

```yaml
policies:
  - Never push to main.
agents:
  - id: triage-bot
    description: Labels incoming issues.
    triggers: ["event: issue.opened"]
    outputs: [acme/web issues]
    owner: "@maya"
    escalation: "#eng-leads"
    approval: May label, may not close.
routines:
  - id: weekly-report
    agent: triage-bot        # inherits owner, escalation and approval
    schedule: 0 9 * * 1      # or "every 4h", "daily at 09:00"
    sources: [acme/web]
    outputs: ["#engineering"]
```

In `AGENTS.md`, each subsection of an `## Agents` heading is an agent, with optional lines such as
`- Owner: @maya`. All other sections count as fleet policy. In Claude Code agents, `owner`,
`escalation`, `approval` and `outputs` can go in the frontmatter, and `Owner: @maya` lines in the
body work as well.

## CLI

```text
rosterlint [path] [options]

  -f, --format <format>   terminal (default), md or json
      --strict            exit with 2 if there are warnings
  -c, --config <path>     config file
  -a, --adapter <id>      use one adapter instead of all that match
      --no-color          disable colors
```

| Exit code | Meaning |
| --- | --- |
| 0 | Pass (warnings are allowed without `--strict`) |
| 1 | At least one error |
| 2 | Warnings only, with `--strict` |
| 3 | rosterlint could not run: bad flag, path, config or roster file |

## Configuration

Put `rosterlint.config.json`, `.yaml` or `.yml` in the directory you lint. Everything is optional;
these are the defaults, apart from `ignore` and the two lists of exceptions:

```yaml
strict: false
ignore: ["drafts/"]              # added to .rosterlintignore
rules:
  RL001: { level: error, similarity: 0.4, allowSharedOutputs: ["#engineering"] }
  RL002: { level: error, windowMinutes: 60 }
  RL003: { level: warn, minIntervalMinutes: 120, allow: [uptime-watcher] }
  RL004: { level: warn, require: [owner, escalation, approval] }
  RL005: warn                    # "off", "warn" or "error"
  RL006: error
```

`.rosterlintignore` uses `.gitignore` syntax.

## SDK

Run the same rules inside your own harness, as agents register:

```ts
import { createRosterGuard } from "rosterlint";

const guard = createRosterGuard({
  mode: "enforce",
  policies: ["Never push to main."],
});

guard.registerAgent({
  id: "triage-bot",
  description: "Labels incoming issues.",
  triggers: ["event: issue.opened"],
  owner: "@maya",
  escalation: "#eng-leads",
  approval: "May label, may not close.",
});
guard.registerRoutine({ id: "weekly-report", agent: "triage-bot", schedule: "0 9 * * 1" });

guard.audit(); // once, at the end of boot
```

| Mode | Logs findings | On an error-level finding |
| --- | --- | --- |
| `observe` | no | allows it; read `decision.findings` or use `onEvent` |
| `warn` (default) | yes | allows it |
| `enforce` | yes | throws `RosterGuardError` and does not register it |

With `config: { strict: true }`, warnings block too. A malformed spec throws in every mode.
Registration skips checks that depend on what has yet to be registered, such as "this agent has no
routines"; `audit()` covers those.

`loadRoster(path)`, `lintRoster(roster)` and `render(report, format)` are exported for scripts.

## Safety

- **Allowlist.** Each adapter can open only the files listed above. `.env` files, keys, credential
  files, cookies and databases are refused even through a symlink, and so is any link that leaves
  the project.
- **Settings.** From `.mcp.json`, only server names are kept. From `settings.json`, only the default
  permission mode, the number of ask and deny rules, and disabled server names are used. Environment
  values, arguments and headers are never copied.
- **Redaction.** Strings that look like credentials are masked in every report. This is a safety
  net, not a secret scanner.
- **No code execution.** Config and frontmatter are data only.

## Roadmap

v0.2 plans: `beforeDispatch` and `beforeOutput` runtime hooks, an NDJSON event ledger, and a local
MCP server. The hook types are already exported, but nothing calls them yet.

More adapters are welcome: Grok Bot, Muse Code, CrewAI, LangGraph, A2A Agent Cards. See
[CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
