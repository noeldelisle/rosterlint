/** A problem with the input (path, config, roster file) rather than with the roster's design. */
export class RosterlintError extends Error {
  override name = "RosterlintError";
}
