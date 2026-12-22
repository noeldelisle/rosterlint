#!/usr/bin/env bash
# Runs rosterlint for action.yml. Findings do not fail this script, only being unable to lint does:
# action.yml applies `fail-on` after it has uploaded the report.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

fail() {
  echo "::error title=rosterlint::$1"
  exit 3
}

case "$INPUT_FAIL_ON" in
  error | warning | never) ;;
  *) fail "fail-on must be error, warning or never" ;;
esac
case "$INPUT_UPLOAD_SARIF" in
  true | false) ;;
  *) fail "upload-sarif must be true or false" ;;
esac

# Checked here instead of calling setup-node, which would change Node for the rest of the job.
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' 2>/dev/null ||
  fail "rosterlint needs Node 20 or later; run actions/setup-node first"

if [ ! -f "$root/dist/cli.js" ] || [ ! -d "$root/node_modules/commander" ]; then
  echo "::group::Build rosterlint"
  # --include=dev because the build needs it even if the job sets NODE_ENV=production.
  (cd "$root" && npm ci --include=dev --ignore-scripts --no-audit --no-fund && npm run build) || fail "could not build rosterlint"
  echo "::endgroup::"
fi

lint() {
  if [ "$INPUT_FAIL_ON" = warning ]; then set -- --strict "$@"; fi
  node "$root/dist/cli.js" "$@" -- "$INPUT_PATH"
}

# 1 and 2 mean that there are findings. Anything higher means that there is no report.
code=0
json="$(lint --format json)" || code=$?
[ "$code" -le 2 ] || fail "could not lint $INPUT_PATH"

# The report quotes repository text, which must not be read as workflow commands.
pause="$(node -p 'crypto.randomUUID()')"
echo "::stop-commands::$pause"
shown=0
lint --format "$INPUT_FORMAT" || shown=$?
echo
echo "::$pause::"
[ "$shown" -le 2 ] || fail "could not write a $INPUT_FORMAT report"

sarif="$INPUT_SARIF_FILE"
if [ -z "$sarif" ] && { [ "$INPUT_UPLOAD_SARIF" = true ] || [ "$INPUT_FORMAT" = sarif ]; }; then
  sarif=rosterlint.sarif
fi
if [ -n "$sarif" ]; then
  mkdir -p "$(dirname "$sarif")"
  written=0
  lint --format sarif >"$sarif" || written=$?
  [ "$written" -le 2 ] || fail "could not write $sarif"
fi

{
  echo "sarif-file=$sarif"
  echo "exit-code=$code"
  node -e '
    const { summary } = JSON.parse(require("fs").readFileSync(0, "utf8"));
    console.log(`findings=${summary.errors + summary.warnings}\nerrors=${summary.errors}\nwarnings=${summary.warnings}`);
  ' <<<"$json"
} >>"$GITHUB_OUTPUT"
