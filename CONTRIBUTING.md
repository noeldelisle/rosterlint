# Contributing to rosterlint

New adapters are the most useful contribution, and most fit in one file.

## Setup

You need Node 20 or later.

```sh
npm install
npm test         # typecheck, build, then all tests
npm run demo     # lint the example fleet
```

## Add an adapter

1. Copy the template below to `src/adapters/<your-id>.ts`.
2. Add it to the `adapters` array in `src/adapters/index.ts`.
3. Add a small fixture in `tests/fixtures/<your-id>/` and a test in `tests/adapters.test.ts`.
4. Add a row to the "What it reads" table in the README.

```ts
import { asRecord, parseData } from "../util/parse.js";
import { createSafeFs } from "../util/safe-fs.js";
import { buildRoster } from "./build.js";
import type { Adapter, AdapterOptions } from "./types.js";

// The only files this adapter may open. Keep it as narrow as you can.
const FILES = ["my-tool/agents/*.yaml"];

const open = (rootDir: string, options?: AdapterOptions) =>
  createSafeFs(rootDir, { allow: FILES, ignore: options?.ignore });

export const myTool: Adapter = {
  id: "my-tool",

  async detect(rootDir, options) {
    return (await (await open(rootDir, options)).files()).length > 0;
  },

  async load(rootDir, options) {
    const fs = await open(rootDir, options);
    const agents = [];
    for (const source of await fs.files()) {
      const raw = asRecord(parseData((await fs.read(source)) ?? "", source));
      agents.push({
        id: String(raw.name ?? source),
        description: String(raw.role ?? ""),
        instructions: String(raw.prompt ?? ""),
        triggers: ["on-demand"],
        owner: raw.owner ? String(raw.owner) : undefined,
        source,
      });
    }
    return buildRoster("my-tool", { agents, diagnostics: fs.skipped });
  },
};
```

[docs/writing-an-adapter.md](docs/writing-an-adapter.md) explains each field and which rule uses it.

## Add a rule

Open an issue first, so we can agree on what it should and should not flag. Then follow
[docs/writing-a-rule.md](docs/writing-a-rule.md).

## Change the MCP server

`src/mcp/server.ts` is small on purpose: JSON-RPC over stdio, tools only, no runtime dependency. It
calls `auditPath` in `src/audit.ts`, as the CLI does, so lint logic belongs in the engine and rules
and not in the server. New adapters and rules show up in its tools without any change.

Tools must stay read-only and offline, and results must stay within the size limits at the top of the
file. Tests are in `tests/mcp.test.ts`. To try the built server by hand:

```sh
npm run build
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node dist/cli.js mcp
```

## Pull request checklist

- [ ] `npm test` passes.
- [ ] New behavior has a test, including a case that must **not** be flagged if you touched a rule.
- [ ] Adapters read files only through `createSafeFs`, with a narrow allowlist.
- [ ] Fixtures are invented: no real names, tokens or company data.
- [ ] MCP tools are read-only and their results are capped and redacted.
- [ ] No network calls, and no new runtime dependency without prior discussion.
- [ ] If the example report changed on purpose, update the snapshots with `npx vitest run -u`, review
      the diff, and paste the output of `npm run --silent demo -- --no-color` into the README.
