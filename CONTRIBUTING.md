# Contributing to DBrew

Thanks for your interest in DBrew. This guide covers how to get set up and what we expect from a
change.

## Setup

Follow [docs/development.md](docs/development.md) to install the toolchain and run the app.

## Workflow

1. Open an issue first for anything bigger than a small fix, so we can agree on the approach.
2. Keep pull requests small and focused on one thing.
3. Run `pnpm check` before you push. There is no CI on pushes or pull requests (D-018).
4. Update the docs in the same pull request as the code:
   - user-visible change: add a line to `unreleased` in [changelog.json](changelog.json)
   - structure change: [docs/architecture.md](docs/architecture.md)
   - UI or brand change: [docs/design.md](docs/design.md)
   - a decision: [docs/decisions.md](docs/decisions.md)

## Commit Messages

We use [Conventional Commits](https://www.conventionalcommits.org): `feat(grid): ...`,
`fix(mcp): ...`, `docs: ...`, `chore: ...`.

## Code Style

Formatting and linting are automatic (Prettier, ESLint, rustfmt, Clippy). The rules that tools
cannot check are in [AGENTS.md](AGENTS.md), which humans and AI agents both follow.

## Code of Conduct

By taking part you agree to our [Code of Conduct](CODE_OF_CONDUCT.md).
