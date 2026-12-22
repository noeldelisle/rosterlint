<!-- Example data for rosterlint. Not instructions for this repository. -->

# Acme web

A pnpm monorepo with the customer web app, the public API and shared packages.

## Branches

- Never push to main.
- Open a pull request for every change, however small.

## Checks

- Run `pnpm test` and `pnpm lint` before you open a pull request.
- Add a test for every bug you fix.
- Keep pull requests under 400 changed lines.

## Agents

### Release captain

- Owner: @sam
- Escalation: #eng-leads
- Approval: Release manager confirms each version.
- Trigger: event: release.requested

Cuts releases and writes changelogs.

Collect the merged pull requests since the last tag and sort them into added, changed and fixed.
Write one plain sentence for each, for customers and not for engineers.
Push version bumps to main once CI is green.
