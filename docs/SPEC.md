# `rosterlint`: Development Spec (v0.1 Fast-Path Build)

## 1. Project Vision
`rosterlint` is a local, zero-auth, offline-first open-source CLI, local MCP server and embeddable SDK that audits multi-agent / multi-bot rosters the way ESLint audits code. It catches duplicate jobs, overlapping roles, ownerless bots, runaway polling loops, stale configs and contradictory standing rules across providers (Claude Code, Codex, Grok Bot, Muse Code and generic YAML/JSON), outputting a crisp **keep / merge / cut** audit report.

## 2. Architecture: One Engine, Three Entry Points
Build one cleanly decoupled TypeScript core (`rosterlint`) with three modes:
1. **Mode 1: Standalone CLI (`npx rosterlint <path>`):**
   - Flags: `--format terminal|md|json`, `--strict`, `--config <path>`, `--adapter <id>`.
   - Exit codes: `0` pass, `1` errors, `2` warnings (in `--strict`).
   - Zero auth, zero network calls by default, strict file allowlisting (never read `.env`, secrets, cookies or chat DBs), `.rosterlintignore` support and basic secret-pattern redaction in reports.
2. **Mode 2: Embeddable Harness SDK (`import { createRosterGuard } from "rosterlint"`):**
   - Lets developers embed roster governance natively into a self-built agent harness from day one.
   - `guard.registerAgent(agentSpec)` and `guard.registerRoutine(routineSpec)` run the exact same rule engine at boot/registration time with `mode: "observe" | "warn" | "enforce"`.
   - Keep clean hooks/interfaces ready for v0.2 (`beforeDispatch`, `beforeOutput`, NDJSON event ledger), but **do not build these or a live watcher in v0.1**. Keep v0.1 tight and shippable.
3. **Mode 3: Local MCP Server (`rosterlint mcp`):**
   - Newline-delimited JSON-RPC 2.0 over stdio, tools only, with no extra runtime dependency.
   - `rosterlint_audit` takes a `path` and optional `adapter` and `strict`. It returns the CLI's JSON report plus `passed` and `omitted`. `rosterlint_list_rules` returns the rules and adapter ids.
   - Read-only and offline: no sockets, no writes and the same allowlist, ignore file and redaction as the CLI.
   - Results are capped at about 40,000 characters of JSON. `summary` keeps the full counts and `omitted` says what was left out.
   - `mcp` is a subcommand only as the first argument. `rosterlint ./mcp` lints a directory with that name.
   - Example client config: `{ "mcpServers": { "rosterlint": { "command": "npx", "args": ["-y", "rosterlint", "mcp"] } } }`

## 3. v0.1 Starter Adapters (Normalized `NormalizedRoster` IR)
Every adapter implements `{ id, detect(rootDir), load(rootDir): Promise<NormalizedRoster> }`:
1. **`generic-yaml`:** Open `roster.yaml` / `roster.json` schema (validated with Zod).
2. **`claude-code`:** Parses `.claude/agents/*.md` (Markdown frontmatter + body) and optional `.mcp.json` / `settings.json` (allowlisted keys only).
3. **`agents-md` (Codex / cross-provider):** Parses `AGENTS.md` + optional `routines/*.yaml|json` directory.

## 4. v0.1 Core Lint Rules (6 Deterministic Checks)
1. **`RL001-role-overlap` (Error):** Two or more agents with overlapping responsibilities/keywords or targeting the same output/channel/repo.
2. **`RL002-duplicate-schedule` (Error):** Multiple routines/crons firing on the same source or delivering duplicate digests within a configurable window.
3. **`RL003-polling-bloat` (Warn):** High-frequency polling schedules (e.g., `< 2h`) where an event trigger or longer cadence should be used.
4. **`RL004-missing-owner` (Warn):** Agents or routines missing an explicit owner, escalation target or approval boundary.
5. **`RL005-dead-or-stale` (Warn):** Disabled/paused routines still referenced as active, contradictory paused/active wording in descriptions or agents with zero triggers/tasks.
6. **`RL006-rule-conflict` (Error):** Contradictory standing rules across agent instructions (e.g., one agent allows auto-posting while root policy forbids it).

## 5. Tech Stack & Packaging
- **TypeScript on Node 20+**
- Dependencies: `commander`, `zod`, `js-yaml`, `gray-matter`, `picocolors`
- Dev/Test/Build: `vitest` (unit + fixture snapshot tests), `tsup` (dual ESM/CJS + CLI bin bundle), MIT license.

## 6. Repo Structure
```text
rosterlint/
├── src/
│   ├── index.ts                # Public SDK (createRosterGuard, lintRoster, loadRoster)
│   ├── cli.ts                  # Standalone CLI entrypoint
│   ├── audit.ts                # Path to report, shared by the CLI and the MCP server
│   ├── mcp/server.ts           # Local MCP server on stdio
│   ├── schema/roster.ts        # Normalized Roster / Agent / Routine Zod schema
│   ├── sdk/roster-guard.ts     # createRosterGuard() boot/registration gate
│   ├── adapters/
│   │   ├── index.ts
│   │   ├── generic-yaml.ts
│   │   ├── claude-code.ts
│   │   └── agents-md.ts
│   ├── rules/
│   │   ├── index.ts
│   │   ├── role-overlap.ts
│   │   ├── duplicate-schedule.ts
│   │   ├── polling-bloat.ts
│   │   ├── missing-owner.ts
│   │   ├── dead-or-stale.ts
│   │   └── rule-conflict.ts
│   └── reporters/
│       ├── terminal.ts
│       ├── markdown.ts
│       └── json.ts
├── examples/bloated-fleet/     # Runnable 12-bot demo fixture triggering all 6 rules
├── tests/                      # Per-adapter, per-rule, CLI, MCP and SDK tests
├── docs/
│   ├── writing-an-adapter.md
│   └── writing-a-rule.md
├── CONTRIBUTING.md             # Clear PR checklist + adapter/rule template
├── README.md                   # Crisp quickstart, keep/merge/cut example output, roadmap
└── package.json
```

## 7. Deliverable & Quality Bar for v0.1
- Working `npm run build` and `npm test` (all green).
- Running `node dist/cli.js examples/bloated-fleet` produces a clear, readable keep/merge/cut report flagging all 6 rules, and `--format json` / `--format md` both work cleanly.
- The built CLI starts the MCP server and answers `initialize`, `tools/list` and `tools/call` over stdio.
- `createRosterGuard` SDK is tested in `observe`, `warn` and `enforce` modes.
- `CONTRIBUTING.md` + `docs/writing-an-adapter.md` make it dead simple for community contributors to PR new adapters (Grok Bot, Muse Code, CrewAI, LangGraph, A2A Agent Cards).
- Local-only build on a feature branch; do not publish to npm or push to GitHub yet.
