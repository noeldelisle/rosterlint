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

In CI, as a [GitHub Action](#github-action):

```yaml
- uses: noeldelisle/rosterlint@v0
```

This is what it prints for [`examples/bloated-fleet`](examples/bloated-fleet), an invented 12-bot
fleet that trips every rule:

```text
rosterlint examples/bloated-fleet
12 agents, 5 routines, 3 instruction files via generic-yaml, claude-code, agents-md, instruction-files

KEEP (11)
  standup-scribe         agent    absorbs daily-digest  RL001
  ticket-poller          agent
  uptime-watcher         agent
  metrics-reporter       agent    RL005
  social-listener        agent    RL005
  invoice-matcher        agent
  pr-reviewer            agent    absorbs code-critic, security-reviewer  RL001
  release-captain        agent    RL006
  morning-standup        routine  absorbs overnight-digest  RL002
  poll-tickets           routine  RL003
  ping-status            routine  RL003

MERGE (4)
  daily-digest           agent    into standup-scribe  RL001 RL006 RL004
  code-critic            agent    into pr-reviewer  RL001 RL004
  security-reviewer      agent    into pr-reviewer  RL001 RL004
  overnight-digest       routine  into morning-standup  RL002 RL004

CUT (2)
  onboarding-buddy       agent    RL005
  weekly-metrics-export  routine  RL005

TOKENS IF YOU APPLY THIS REPORT
  definitions                    1,127 →     705  -37%
  scheduled runs, per month  2,131,676 → 106,166  -95%
  Estimate: 4 characters per token, roster text only. Assumes merged prompts go away and polling slows to the RL003 minimum.

FINDINGS
  error RL001-role-overlap  2 agents overlap: "standup-scribe", "daily-digest"
          standup-scribe ↔ daily-digest: shared keywords: standup, digest; same output: #engineering
        → Merge them into one agent, or give each a distinct job and output.
  error RL001-role-overlap  3 agents overlap: "code-critic", "pr-reviewer", "security-reviewer"
          code-critic ↔ pr-reviewer: 75% role similarity; same output: acme/web pull requests
          code-critic ↔ security-reviewer: 67% role similarity
          pr-reviewer ↔ security-reviewer: 88% role similarity
        → Merge them into one agent, or give each a distinct job and output.
  error RL002-duplicate-schedule  2 routines duplicate each other within 1h: "morning-standup", "overnight-digest"
          morning-standup: 0 9 * * 1-5
          overnight-digest: 30 8 * * *
          morning-standup ↔ overnight-digest: same source: acme/web; duplicate delivery to #engineering
        → Keep one routine and have it deliver to everyone who needs the result.
  error RL006-rule-conflict  agent "daily-digest" contradicts fleet policy "no-auto-posting"
          no-auto-posting: "Never auto-post to any channel without human approval." ✗ daily-digest: "Auto-post the digest to the engineering channel without approval."
        → Decide which rule wins and delete or rewrite the other.
  error RL006-rule-conflict  agent "release-captain" contradicts fleet policy "branches"
          branches: "Never push to main." ✗ release-captain: "Push version bumps to main once CI is green."
        → Decide which rule wins and delete or rewrite the other.
  error RL008-instruction-size-cap  packages/api/AGENTS.md is 33.9 KiB, over the 32 KiB that Codex loads
          AGENTS.md: 831 bytes
          packages/api/AGENTS.md: 34,751 bytes, limit 32,768
          Codex drops the last 2,814 bytes, from line 402 on
        → Move reference material into separate files that the agent opens when it needs them, or have everyone who uses Codex here raise `project_doc_max_bytes`.
  warn  RL003-polling-bloat  routine "poll-tickets" polls every 5m (minimum 2h)
          schedule: */5 * * * *
          up to 288 runs a day
        → Use an event trigger or webhook, or lengthen the interval.
  warn  RL003-polling-bloat  routine "ping-status" polls every 10m (minimum 2h)
          schedule: every 10 minutes
          up to 144 runs a day
        → Use an event trigger or webhook, or lengthen the interval.
  warn  RL004-missing-owner  agent "daily-digest" has no owner, escalation target, approval boundary
        → Set `owner`, `escalation`, `approval`.
  warn  RL004-missing-owner  agent "code-critic" has no escalation target, approval boundary
        → Set `escalation`, `approval`.
  warn  RL004-missing-owner  agent "security-reviewer" has no owner, escalation target, approval boundary
        → Set `owner`, `escalation`, `approval`.
  warn  RL004-missing-owner  routine "overnight-digest" has no owner, escalation target, approval boundary
        → Set `owner`, `escalation`, `approval`.
  warn  RL005-dead-or-stale  routine "weekly-metrics-export" is paused but still referenced by "metrics-reporter"
        → Remove the routine and the references to it, or re-enable it.
  warn  RL005-dead-or-stale  agent "social-listener" is active but its description says otherwise
          "Paused until the new brand guidelines land."
        → Make the status and the description agree.
  warn  RL005-dead-or-stale  agent "onboarding-buddy" has no triggers, tasks or routines
        → Remove it, or give it a trigger or task.
  warn  RL007-instruction-shadowing  CLAUDE.md hides AGENTS.md and packages/api/AGENTS.md from Claude Code
          By default Claude Code reads AGENTS.md only where no CLAUDE.md or CLAUDE.local.md applies
        → Add the line `@AGENTS.md` to CLAUDE.md, and put a CLAUDE.md that contains `@AGENTS.md` next to each nested AGENTS.md.
  warn  RL007-instruction-shadowing  instruction files contradict each other: "AGENTS.md", "CLAUDE.md"
          AGENTS.md:9 "Never push to main." ✗ CLAUDE.md:9 "Push to main when a change only touches docs."
        → Codex and Claude Code now follow different rules. Decide which one is right and keep it in one file.
  warn  RL007-instruction-shadowing  CLAUDE.md repeats 3 instructions of AGENTS.md
          AGENTS.md:14 = CLAUDE.md:10 "Run pnpm test and pnpm lint before you open a pull request."
          AGENTS.md:15 = CLAUDE.md:11 "Add a test for every bug you fix."
          AGENTS.md:16 = CLAUDE.md:12 "Keep pull requests under 400 changed lines."
        → Keep the shared rules in AGENTS.md, and replace the copy with an `@AGENTS.md` import.

6 errors, 12 warnings  keep 11 · merge 4 · cut 2
```

To try the example yourself:

```sh
git clone https://github.com/noeldelisle/rosterlint && cd rosterlint
npm install && npm run build
node dist/cli.js examples/bloated-fleet
```

## GitHub Action

```yaml
# .github/workflows/rosterlint.yml
name: rosterlint
on: [push, pull_request]

permissions:
  contents: read
  security-events: write # only for upload-sarif

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: noeldelisle/rosterlint@v0
        with:
          upload-sarif: true # show findings as code scanning alerts
```

| Input | Default | Meaning |
| --- | --- | --- |
| `path` | `.` | Project directory or roster file |
| `format` | `terminal` | Format of the report in the job log: `terminal`, `md`, `json` or `sarif` |
| `fail-on` | `error` | When to fail the job: `error`, `warning` or `never` |
| `sarif-file` | none | Where to write a SARIF report. If one is needed and this is empty, `rosterlint.sarif` |
| `upload-sarif` | `false` | Upload the SARIF report to code scanning |

| Output | Meaning |
| --- | --- |
| `sarif-file` | Path of the SARIF report, or empty |
| `findings`, `errors`, `warnings` | Number of findings, in total and by level |
| `exit-code` | Exit code of rosterlint, [as below](#cli) |

The action needs Node 20 or later, which GitHub's own runners have. Code scanning is free for public
repositories; private ones need GitHub Code Security. Pull requests from forks cannot upload.
With `strict: true` in your config, `fail-on: error` fails on warnings too.

## Rules

| Rule | Level | Catches |
| --- | --- | --- |
| `RL001-role-overlap` | error | Agents with overlapping roles or keywords, or writing to the same output |
| `RL002-duplicate-schedule` | error | Routines reading the same source, or sending the same digest, within a time window |
| `RL003-polling-bloat` | warn | Polling more often than every 2 hours |
| `RL004-missing-owner` | warn | No owner, escalation target or approval boundary |
| `RL005-dead-or-stale` | warn | Paused routines still in use, status that contradicts the description, agents with nothing to do |
| `RL006-rule-conflict` | error | Rules that contradict each other between fleet policy and agents, or between agents |
| `RL007-instruction-shadowing` | warn | `AGENTS.md` and `CLAUDE.md` files that hide, repeat or contradict each other |
| `RL008-instruction-size-cap` | error | `AGENTS.md` files over the 32 KiB that Codex loads. A warning from 80% |

RL001, RL006 and RL007 compare words, not meaning. They can miss a paraphrase, so treat a clean
report as a good sign and not as proof.

### Instruction files

Coding agents do not always read the file you think they read. RL007 and RL008 follow the default
loading rules of each tool:

- **Claude Code** reads `AGENTS.md` only where no `CLAUDE.md`, `.claude/CLAUDE.md` or
  `CLAUDE.local.md` applies, in the same directory or above. An `@AGENTS.md` import or a symlink
  fixes that. ([docs](https://code.claude.com/docs/en/memory#agents-md))
- **Codex** reads one file per directory, and `AGENTS.override.md` replaces `AGENTS.md`, even if it
  is empty.
- **Codex** adds up the files from the project root down to where it was started and cuts off
  everything after 32 KiB (32,768 bytes). A small nested file can be lost because the root file is
  large. If you changed `project_doc_max_bytes`, set `maxBytes` to match.

### Token estimate

The report estimates what the roster costs in prompt tokens now, and after you apply every merge, cut
and polling fix. It counts 4 characters per token and only the text in the roster. What agents fetch
and write comes on top. Text that you carry over into a merged agent reduces the saving.

## What it reads

| Adapter | Files |
| --- | --- |
| `generic-yaml` | `roster.yaml`, `roster.yml` or `roster.json` |
| `claude-code` | `.claude/agents/**/*.md`, plus selected keys from `.mcp.json` and `.claude/settings.json` |
| `agents-md` | `AGENTS.md` and `routines/*.{yaml,yml,json}` |
| `instruction-files` | `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md` and `CLAUDE.local.md` in every directory |

`instruction-files` skips dependencies, build output and worktrees, such as `node_modules`, `dist` and
`.claude/worktrees`. It is only used for RL007 and RL008.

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

  -f, --format <format>   terminal (default), md, json or sarif
      --strict            exit with 2 if there are warnings
  -c, --config <path>     config file
  -a, --adapter <id>      use one adapter instead of all that match
      --no-color          disable colors

rosterlint mcp            run the local MCP server on stdio
```

`mcp` is the subcommand only as the first argument. To lint a directory with that name, use
`rosterlint ./mcp`.

| Exit code | Meaning |
| --- | --- |
| 0 | Pass (warnings are allowed without `--strict`) |
| 1 | At least one error |
| 2 | Warnings only, with `--strict` |
| 3 | rosterlint could not run: bad flag, path, config or roster file |

`--format sarif` prints SARIF 2.1.0 for GitHub code scanning and other viewers. Run it from the root
of the repository, so that the file paths in it are relative to that:

```sh
npx rosterlint . --format sarif > rosterlint.sarif
```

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
  RL007: { level: warn, minRepeated: 3 }
  RL008: { level: error, maxBytes: 32768, warnAt: 0.8 }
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

`loadRoster(path)`, `lintRoster(roster)` and `render(report, format)` are exported for scripts. The
report holds the token estimate in `tokens`.

## MCP server

`rosterlint mcp` is a small, read-only MCP server that runs on your machine and talks over stdio. An
agent can use it to audit a roster without a shell. Add it to your client's config:

```json
{
  "mcpServers": {
    "rosterlint": { "command": "npx", "args": ["-y", "rosterlint", "mcp"] }
  }
}
```

From a clone, use `node` as the command and `["/absolute/path/to/rosterlint/dist/cli.js", "mcp"]` as
the arguments.

| Tool | Arguments | Returns |
| --- | --- | --- |
| `rosterlint_audit` | `path`, optional `adapter` and `strict` | The CLI's JSON report, plus `passed` and `omitted` |
| `rosterlint_list_rules` | none | Rules with their default level, and adapter ids |

The audit uses the config file and `.rosterlintignore` of the project, like the CLI. A relative `path`
starts at the directory the client runs the server in, so absolute paths are safer.

Reports are capped at about 40,000 characters of JSON. Errors come first, then as many warnings as
fit. Long texts are cut at 300 characters and lists inside a finding or verdict at 10 entries.
`summary` always counts the whole roster and `omitted` says how much was left out. Run the CLI for the
full report.

## Safety

- **Allowlist.** Each adapter can open only the files listed above. `.env` files, keys, credential
  files, cookies and databases are refused even through a symlink, and so is any link that leaves
  the project.
- **Settings.** From `.mcp.json`, only server names are kept. From `settings.json`, only the default
  permission mode, the number of ask and deny rules, and disabled server names are used. Environment
  values, arguments and headers are never copied.
- **Redaction.** Strings that look like credentials are masked in every report and MCP result. This
  is a safety net, not a secret scanner.
- **No code execution.** Config and frontmatter are data only.
- **Read-only MCP server.** It uses the same allowlist and redaction, opens no socket and writes no
  files. It can audit any path that your user account can read, so connect it only to agents you
  trust with that.

## Roadmap

v0.2 plans: `beforeDispatch` and `beforeOutput` runtime hooks and an NDJSON event ledger. The hook
types are already exported, but nothing calls them yet.

More adapters are welcome: Grok Bot, Muse Code, CrewAI, LangGraph, A2A Agent Cards. See
[CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
