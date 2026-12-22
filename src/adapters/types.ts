import type { NormalizedRoster } from "../schema/roster.js";

export interface AdapterOptions {
  /** Extra ignore patterns from config, on top of .rosterlintignore. */
  ignore?: readonly string[];
}

export interface Adapter {
  /** Kebab-case id used by `--adapter`. */
  id: string;
  /** Cheap check for whether `rootDir` holds this adapter's files. */
  detect(rootDir: string, options?: AdapterOptions): Promise<boolean>;
  /** Reads the files and returns the normalized roster. Must go through `createSafeFs`. */
  load(rootDir: string, options?: AdapterOptions): Promise<NormalizedRoster>;
}
