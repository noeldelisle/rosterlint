import { isAbsolute, relative, sep } from "node:path";
import { Command, CommanderError, Option } from "commander";
import pc from "picocolors";
import { adapters } from "./adapters/index.js";
import { auditPath } from "./audit.js";
import { RosterlintError } from "./errors.js";
import { runMcpServer } from "./mcp/server.js";
import { FORMATS, render, type Format } from "./reporters/index.js";
import { sanitize } from "./util/redact.js";
import { VERSION } from "./version.js";

/** rosterlint could not run: bad flags, path, config or roster file. */
export const EXIT_FAILURE = 3;

/** `mcp` is the one path that needs a prefix, because the first argument also names the subcommand. */
const MCP_DIR_HINT = "To lint a directory named mcp, use `rosterlint ./mcp`.";

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

interface Flags {
  format: Format;
  strict?: boolean;
  config?: string;
  adapter?: string;
  color: boolean;
}

/** Path from the working directory, or nothing if `rootDir` is not inside it. */
function repoPath(rootDir: string): string | undefined {
  const path = relative(process.cwd(), rootDir);
  return isAbsolute(path) || path.split(sep)[0] === ".." ? undefined : path.split(sep).join("/");
}

/** Runs the CLI and resolves to its exit code. Never calls `process.exit`. */
export async function run(args: readonly string[], io: CliIo): Promise<number> {
  let code = 0;
  const lint = new Command("rosterlint")
    .description("Audit an agent roster and report what to keep, merge or cut.")
    .version(VERSION)
    .argument("[path]", "project directory or roster file", ".")
    .addOption(new Option("-f, --format <format>", "report format").choices(FORMATS).default("terminal"))
    .option("--strict", "exit with 2 if there are warnings")
    .option("-c, --config <path>", "config file (default: rosterlint.config.{json,yaml,yml} in the target)")
    .option("-a, --adapter <id>", `use one adapter: ${adapters.map((a) => a.id).join(", ")} (default: all that match)`)
    .option("--no-color", "disable colors")
    .addHelpText("after", "\nExit codes: 0 pass, 1 errors, 2 warnings with --strict, 3 could not run")
    .addHelpText("after", `\n\`rosterlint mcp\` runs the local MCP server on stdio. ${MCP_DIR_HINT}`)
    .action(async (path: string, flags: Flags) => {
      const { report, rootDir, exitCode } = await auditPath(path, flags);
      const color = flags.color && pc.isColorSupported;
      io.stdout(render(report, flags.format, { color, root: repoPath(rootDir) }));
      code = exitCode;
    });
  const mcp = new Command("rosterlint mcp")
    .description("Run the local, read-only MCP server on stdio.")
    .showHelpAfterError(MCP_DIR_HINT)
    .action(async () => {
      if (process.stdin.isTTY) io.stderr(`rosterlint: MCP server waiting for a client on stdin. ${MCP_DIR_HINT}\n`);
      await runMcpServer();
    });
  // Not a commander subcommand: that would also claim `-- mcp`, `--strict mcp` and a path named `help`.
  const [program, rest] = args[0] === "mcp" ? [mcp, args.slice(1)] : [lint, args];
  program.exitOverride().configureOutput({ writeOut: io.stdout, writeErr: io.stderr });
  try {
    await program.parseAsync(rest, { from: "user" });
  } catch (error) {
    // Commander has already printed its own message; --help and --version arrive here with code 0.
    if (error instanceof CommanderError) return error.exitCode === 0 ? 0 : EXIT_FAILURE;
    const known = error instanceof RosterlintError;
    const detail = error instanceof Error ? (known ? error.message : (error.stack ?? error.message)) : String(error);
    io.stderr(`rosterlint: ${sanitize(detail)}\n`);
    return EXIT_FAILURE;
  }
  return code;
}
