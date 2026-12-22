import { isAbsolute, relative, sep } from "node:path";
import { Command, CommanderError, Option } from "commander";
import pc from "picocolors";
import { adapters, loadRoster, locateRoster } from "./adapters/index.js";
import { loadConfig } from "./config.js";
import { exitCodeFor, lintRoster } from "./engine.js";
import { RosterlintError } from "./errors.js";
import { FORMATS, render, type Format } from "./reporters/index.js";
import { sanitize } from "./util/redact.js";
import { VERSION } from "./version.js";

/** rosterlint could not run: bad flags, path, config or roster file. */
export const EXIT_FAILURE = 3;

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
  const program = new Command("rosterlint")
    .description("Audit an agent roster and report what to keep, merge or cut.")
    .version(VERSION)
    .argument("[path]", "project directory or roster file", ".")
    .addOption(new Option("-f, --format <format>", "report format").choices(FORMATS).default("terminal"))
    .option("--strict", "exit with 2 if there are warnings")
    .option("-c, --config <path>", "config file (default: rosterlint.config.{json,yaml,yml} in the target)")
    .option("-a, --adapter <id>", `use one adapter: ${adapters.map((a) => a.id).join(", ")} (default: all that match)`)
    .option("--no-color", "disable colors")
    .addHelpText("after", "\nExit codes: 0 pass, 1 errors, 2 warnings with --strict, 3 could not run")
    .exitOverride()
    .configureOutput({ writeOut: io.stdout, writeErr: io.stderr })
    .action(async (path: string, flags: Flags) => {
      const { rootDir } = await locateRoster(path);
      const config = await loadConfig(rootDir, flags.config);
      const roster = await loadRoster(path, { adapter: flags.adapter ?? config.adapter, ignore: config.ignore });
      const report = lintRoster(roster, { config, target: path });
      const color = flags.color && pc.isColorSupported;
      io.stdout(render(report, flags.format, { color, root: repoPath(rootDir) }));
      code = exitCodeFor(report, flags.strict ?? config.strict);
    });
  try {
    await program.parseAsync(args, { from: "user" });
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
