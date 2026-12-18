<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/lockup-dark.svg" />
    <img src="assets/brand/lockup-light.svg" alt="DBrew" width="360" />
  </picture>
</p>

<p align="center">
  A clean, lightweight database client with a built-in MCP server.<br />
  Browse, edit and query your databases, or let your AI do it for you.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
</p>

> **Status:** early development. Nothing is usable yet. Star or watch the repo to follow along.

## Why

Most database tools are heavy and busy. DBrew aims to be the opposite: a fast native app with a
calm UI, and an MCP server so tools like Claude Code can explore and query your databases for you.

**Everything stays on your machine.** No accounts, no cloud, no telemetry. Credentials live in your
OS keychain, and the MCP server runs locally.

## Planned Features

- **Connections:** PostgreSQL, MySQL, MariaDB, SQLite and Redis, grouped by project and environment (dev,
  test, prod), with icons, colors and automatic SSH tunnels.
- **Data grid:** fast, spreadsheet-like editing with multi-cell selection, copy and paste.
- **Safe changes:** review the generated SQL before anything is saved.
- **SQL editor:** run queries, keep history and snippets per project.
- **ERD:** a live, auto-laid-out diagram of your schema.
- **MCP server:** connect your AI client and query your data in plain language, with per-connection
  permissions, read-only by default, and your approval before any change on production.
- **Themes:** light, dark and custom themes.

See [docs/roadmap.md](docs/roadmap.md) for the order we plan to build them in.

## Tech Stack

| Layer    | Technology                                                 |
| -------- | ---------------------------------------------------------- |
| Shell    | [Tauri 2](https://tauri.app) (Rust, system webview)        |
| Backend  | Rust, in a Cargo workspace (`crates/*`)                    |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui      |
| Tooling  | pnpm workspaces, ESLint, Prettier, Vitest, Clippy, rustfmt |

## Getting Started

You need Node.js 24+, pnpm, Rust (stable) and the Tauri system dependencies for your OS. The full
list and troubleshooting are in [docs/development.md](docs/development.md).

```bash
pnpm install
pnpm dev        # starts the desktop app with hot reload
pnpm check      # format, lint, typecheck and tests
pnpm build      # builds an installable app into target/release/bundle
pnpm db:up      # optional: seeded PostgreSQL, MySQL, MariaDB, Redis (Docker) and SQLite;
                # logins in docs/development.md#test-databases
```

## Repository Layout

```text
apps/desktop/          Tauri app: React UI (src/) and the Rust shell (src-tauri/)
crates/dbrew-core/     Engine-agnostic domain logic in Rust, no Tauri dependency
crates/dbrew-store/    Local SQLite store for app data
crates/dbrew-drivers/  Database drivers (PostgreSQL first)
assets/brand/          Logo, app icon and brand pack
docker/seed/           Seed data for the test databases in compose.yaml
docs/                  Architecture, design, decisions, ideas and dev guides
changelog.json         Release notes, also shown in the app
```

## Contributing

Contributions are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the
[docs](docs/README.md). Please report security issues privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
