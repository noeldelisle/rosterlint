/** Translates one gitignore-style glob (`*`, `**`, `?`) to a regex source fragment. */
function globSource(glob: string): string {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      if (glob[i + 2] === "/") {
        out += "(?:.*/)?";
        i += 2;
      } else {
        out += ".*";
        i += 1;
      }
    } else if (c === "*") out += "[^/]*";
    else if (c === "?") out += "[^/]";
    else out += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return out;
}

/** Whole-path match, used for adapter allowlists. */
export function matchesGlob(path: string, glob: string): boolean {
  return new RegExp(`^${globSource(glob)}$`).test(path);
}

/** A practical subset of .gitignore: comments, `!` negation, anchoring, trailing `/`, globs. */
export function createIgnore(lines: readonly string[]): (relPath: string) => boolean {
  const rules = lines
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const negate = line.startsWith("!");
      let glob = negate ? line.slice(1) : line;
      const dirOnly = glob.endsWith("/");
      glob = glob.replace(/\/+$/, "");
      const anchored = glob.includes("/");
      glob = glob.replace(/^\//, "");
      const prefix = anchored ? "^" : "^(?:.*/)?";
      const suffix = dirOnly ? "/.*$" : "(?:/.*)?$";
      return { negate, regex: new RegExp(prefix + globSource(glob) + suffix) };
    });
  return (relPath) => rules.reduce((ignored, r) => (r.regex.test(relPath) ? !r.negate : ignored), false);
}
