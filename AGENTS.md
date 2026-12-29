# Working in this project

Run the Matt Pocock setup skill once at project inception when available. Use these conventions directly when the plugin is absent. Update existing CLAUDE.md or AGENTS.md in place. Create AGENTS.md when neither exists.

## Agent skills

### Issue tracker

Use this repository’s GitHub Issues after verifying the original, the published default branch and the tracker. If verification fails, keep work in locally excluded `.scratch/<feature>/`. See the [issue tracker](docs/agents/issue-tracker.md).

### Triage labels

Use the [five triage states](docs/agents/triage-labels.md). Labels and comments never authorize publication, access or deployment.

### Domain docs

Start with one glossary and decision log. Follow [domain guidance](docs/agents/domain.md) when the project has several contexts.

## Delivery

Read the [developer guide](DEVELOPERS.md) and [repository conventions](.github/copilot-instructions.md). Use the Node version in `.node-version`, then run `npm ci` and `npm test`. Run the Contractor drift check for managed files and preserve release gates.

Clarify ambiguous requirements, agree observable examples, split work into testable changes and reproduce bugs before fixing them. Verify through real interfaces. Follow the [handoff checklist](docs/agents/issue-tracker.md#finish-a-handoff) for delegated work. Review behavior separately from project standards. Report evidence, residual risk and recovery in the PR. Respect explicit holds and existing ownership.

Agree on observable tests before implementation. For repository tooling exercise the CLI in real temporary Git checkouts, verify generated workflows and Contractor drift, and run native compatibility tests on each supported OS. Keep project-specific tests with their owners.

For maintained originals, preview the GitHub baseline after the first push and verify approved changes. Include Trunk configuration and fixes in the next change. See the [launch checklist](docs/agents/issue-tracker.md#first-push).
