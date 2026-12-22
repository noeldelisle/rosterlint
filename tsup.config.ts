import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: { index: "src/index.ts" },
    format: ["esm", "cjs"],
    target: "node20",
    dts: true,
  },
  {
    // The shebang in src/cli.ts is preserved, and tsup marks the output executable.
    entry: { cli: "src/cli.ts" },
    format: ["esm"],
    target: "node20",
  },
]);
