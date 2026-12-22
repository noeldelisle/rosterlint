# Writing an adapter

An adapter turns one tool's files into a `NormalizedRoster`. The rules see only that roster, so an
adapter never needs rule-specific code. Start from the template in
[CONTRIBUTING.md](../CONTRIBUTING.md#add-an-adapter).

```ts
interface Adapter {
  id: string;
  detect(rootDir: string, options?: AdapterOptions): Promise<boolean>;
  load(rootDir: string, options?: AdapterOptions): Promise<NormalizedRoster>;
}
```

`detect` should be cheap and specific. Every adapter that returns `true` is loaded, so do not match
on a file that other tools also use.

## Reading files

Use `createSafeFs(rootDir, { allow, ignore })`, never `node:fs`. It enforces your allowlist,
`.rosterlintignore`, the list of protected names (`.env`, keys, databases and so on), a 1 MiB limit,
and the project boundary.

- `files()` lists allowed files that exist, sorted.
- `read(path)` returns the text, or `undefined` if the file is missing or refused.
- `stat(path)` returns the size and the path behind a symlink.
- `skipped` explains refusals. Pass it on as `diagnostics`.

With `**` in `allow`, pass `skipDirs` for directories that are not worth a walk, such as `node_modules`.

`allow` globs support `*` within one directory and `**` across directories.

For parsing, `src/util/parse.ts` has `parseData` (YAML or JSON), `parseFrontmatter` and
`extractGovernance`, which finds `Owner:`, `Escalation:` and `Approval:` lines in a prompt. Their
errors never quote the file, because the quoted part could be a secret. Copy only the keys you need,
and leave out environment values, headers and arguments.

## Mapping fields

Only `id` is required. `buildRoster` validates the result and fills in defaults. List fields accept
an array or a comma-separated string.

| Agent field | Meaning | Used by |
| --- | --- | --- |
| `id`, `name` | Stable id, display name | all |
| `description` | One or two sentences on the job | RL001, RL005, RL006 |
| `responsibilities`, `keywords` | Explicit role; replaces the description when comparing roles | RL001 |
| `outputs` | Channels, repos or files it writes to | RL001 |
| `instructions`, `rules` | Prompt body and standing rules | RL005, RL006 |
| `triggers`, `tasks`, `routines` | What gives it work | RL003, RL005 |
| `status` | `active`, `paused` or `disabled` | all |
| `owner`, `escalation`, `approval` | Governance | RL004 |
| `source`, `line` | File path relative to the root, and the 1-based line of the definition | reports |

| Routine field | Meaning | Used by |
| --- | --- | --- |
| `agent` | Id of the agent that runs it; governance is inherited from it | RL001, RL004, RL005 |
| `schedule` | Cron, or a phrase such as `every 15m` or `daily at 09:00` | RL002, RL003 |
| `trigger` | Event name, instead of a schedule | RL002 |
| `sources`, `outputs` | What it reads, where it delivers | RL001, RL002 |

Two more things to get right:

- **Fleet-wide rules** go in `policies` as `{ id, text, source }`. RL006 checks each agent against
  them.
- **Files that a tool loads by name**, such as `AGENTS.md`, go in `instructionFiles`. The
  `instruction-files` adapter already collects the ones that Codex and Claude Code read.
- **Agents called by name** need `triggers: ["on-demand"]`. Without a trigger, task or routine, RL005
  recommends cutting the agent.

If your format leaves something out, leave the field out as well. Do not invent an owner to silence
RL004.

## Using an adapter without a pull request

```ts
import { lintRoster, loadRoster } from "rosterlint";

const roster = await loadRoster(".", { extraAdapters: [myTool], adapter: "my-tool" });
const report = lintRoster(roster);
```

`buildRoster` and `createSafeFs` are exported from the package for this purpose.
