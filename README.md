<p align="center">
  <img src="assets/brand/social-preview.png" alt="DBrew: a clean database client with a built-in MCP server, next to the app showing a table and its schema tree" width="900" />
</p>

<p align="center">
  A clean, lightweight database client with a built-in MCP server.<br />
  Browse, edit and query your databases, or let your AI do it for you.
</p>

<p align="center">
  <a href="https://github.com/0l1v3rr/dbrew/releases/latest"><img src="https://img.shields.io/github/v/release/0l1v3rr/dbrew" alt="Latest release" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
</p>

## Why

Most database tools are heavy and busy. DBrew aims to be the opposite: a fast native app with a
calm UI, and an MCP server so tools like Claude Code can explore and query your databases for you.

**Everything stays on your machine.** No accounts, no cloud, no telemetry. Credentials live in your
OS keychain, and the MCP server only listens on your own computer. The one request DBrew makes on
its own is the update check, which you can turn off.

## Features

- **Engines:** PostgreSQL, MySQL, MariaDB, SQLite and Redis. More are coming.
- **Connections:** grouped by project and environment (dev, test, prod) with icons and colors,
  SSH tunnels, passwords in the OS keychain, Duplicate for a second connection to the same server.
  Create a new database on a server, with its encoding and collation, and get a connection to it.
  Production is always marked in red.
- **Schema tree:** schemas, tables, views, functions and columns with their types and keys.
- **Redis keys:** browse keys in groups by name, filter by name and type, and read every value: text,
  JSON, lists, sets, hashes, sorted sets and streams, with the time a key has left counting down.
  Edit values and entries, create, rename, expire and delete keys, with the commands shown before
  they run. Run any command in a query tab.
- **Users and permissions:** create users and roles with a generated password, and set what each may
  do with every table in a grid of checkboxes. See the SQL before it runs (PostgreSQL, MySQL,
  MariaDB).
- **Structure:** the tables and views of a schema with their rows, sizes and comments, and for a
  table its columns, indexes, foreign keys and checks. Create and rename tables, add, change and
  drop their parts, count rows exactly, truncate or drop tables, with the SQL shown before it
  runs. Read functions and triggers with their source, and see the values of an enum.
- **Command palette:** Cmd+K or Ctrl+K jumps to any table, connection or open tab.
- **Data grid:** filter with a SQL `WHERE`, sort by several columns, pick columns, page through
  large tables, auto refresh every few seconds. Follow a foreign key to the row it points to. Pick
  enums and booleans from a list and dates from a calendar, and edit JSON in an editor. Edit, add, duplicate and delete rows, saved in one
  transaction, and review the SQL before you save; on production DBrew always shows it first. A tab
  with unsaved edits shows a dot and asks before it closes. Count, Sum and
  Average of the selected cells in the bottom bar.
- **SQL editor:** query tabs with completion, run the statement under the cursor or the selection,
  stop a running query, sample statements for a table. DBrew asks before it runs an `UPDATE` or
  `DELETE` without a `WHERE`.
- **ER diagram:** the tables of a connection on a canvas you can pan and zoom, with the relations
  drawn between the keys, badges for keys, indexes and nullable fields and row counts. Move
  tables, hide some, search, save the whole diagram as an image.
- **MCP server:** let Claude Code, Cursor, Codex or any MCP client list connections, read schemas and run
  queries, with AI access set per connection and your approval before any change on production. It
  can also create databases, draw the ER diagram, create projects and fill in new connections for
  you to save.
- **Comfort:** light and dark themes, tabs that come back at the next start, automatic updates.

The full picture, and what is planned, is in [docs/product.md](docs/product.md).

## Install

Download the latest version from [Releases](https://github.com/0l1v3rr/dbrew/releases/latest):

| System                | File                                            |
| --------------------- | ----------------------------------------------- |
| macOS (Apple silicon) | `DBrew_<version>_aarch64.dmg`                   |
| macOS (Intel)         | `DBrew_<version>_x64.dmg`                       |
| Windows               | `DBrew_<version>_x64-setup.exe` (or the `.msi`) |
| Linux                 | `.AppImage` (updates itself), `.deb` or `.rpm`  |

DBrew is not signed by Apple or Microsoft yet, so the first start shows a warning:

- **macOS:** drag DBrew to Applications, then run this once in Terminal. Without it macOS says the
  app "is damaged": that only means it was downloaded and is not signed by Apple.

  ```bash
  xattr -dr com.apple.quarantine /Applications/DBrew.app
  ```

  If macOS instead says it cannot verify DBrew, open System Settings > Privacy & Security and click
  Open Anyway.

- **Windows:** in the SmartScreen dialog click More info, then Run anyway.

**Updates:** DBrew checks for a new version at startup and installs it when you click Update. The
button at the bottom right of the sidebar checks at any time. Your connections, settings and saved
passwords are kept; DBrew even backs up its own database before an update changes it. Turn the check
at startup off in Settings > General.

## Connect Your AI

DBrew serves MCP on `127.0.0.1` while the app is open. In DBrew, open **Settings > MCP > Connect a
Client** and copy the setup for your client: Claude Code, Cursor, Codex or any other client that
speaks MCP over HTTP. For Claude Code it looks like this:

```bash
claude mcp add --transport http dbrew http://127.0.0.1:7480/mcp --header "Authorization: Bearer <token>"
```

For Codex, add this to `~/.codex/config.toml`:

```toml
[mcp_servers.dbrew]
url = "http://127.0.0.1:7480/mcp"
http_headers = { Authorization = "Bearer <token>" }
```

Each connection has an **AI access** level: No Access, Schema Only, Read (the default) or Read and Write.
Read queries run in a read-only transaction (on Redis only commands the server marks as reading
run), and a change on a production connection waits until
you approve it in DBrew. Then just ask:

- "Which tables in shop-dev hold customer data, and how are they related?"
- "How many orders per month did we get this year? Use the shop-dev connection."
- "Find customers on shop-dev who have not ordered in the last 90 days."
- "Are there duplicate emails in the customers table?"
- "Show me the ER diagram of shop-dev, only the tables around orders."
- "Create a DBrew project for this repo with its logo, and add its local database." DBrew opens the
  filled-in form, and you type the password there: the AI never sees it.
- "Add an index on orders(customer_id) on shop-test." (needs Read and Write)

How the server works, and why, is in [docs/decisions.md](docs/decisions.md) (D-041).

## Documentation

| Doc                                  | What is in it                                     |
| ------------------------------------ | ------------------------------------------------- |
| [Product](docs/product.md)           | Why DBrew exists, principles, features, non-goals |
| [Roadmap](docs/roadmap.md)           | What is done and what comes next                  |
| [Architecture](docs/architecture.md) | Layers, folders, data flow, where your data lives |
| [Decisions](docs/decisions.md)       | Every technical and product decision, numbered    |
| [Design](docs/design.md)             | Brand, colors, UI patterns and shared components  |
| [Development](docs/development.md)   | Setup, commands, test databases, debugging        |
| [Testing](docs/testing.md)           | Test layers and what must be tested               |
| [Releasing](docs/releasing.md)       | How a version is built and published              |
| [All docs](docs/README.md)           | The full index                                    |

What changed in each version is in [changelog.json](changelog.json), and in the app under What's
New.

## Build From Source

You need Node.js 24+, pnpm, Rust (stable) and the Tauri system dependencies for your OS. The full
list and troubleshooting are in [docs/development.md](docs/development.md).

```bash
pnpm install
pnpm dev        # the desktop app with hot reload (runs as DBrew Dev, next to an installed DBrew)
pnpm check      # format, lint, typecheck and tests
pnpm build      # an installable app in target/release/bundle
pnpm db:up      # optional: seeded PostgreSQL, MySQL, MariaDB, Redis (Docker) and SQLite;
                # logins in docs/development.md#test-databases
```

## Tech Stack

| Layer    | Technology                                                                        |
| -------- | --------------------------------------------------------------------------------- |
| Shell    | [Tauri 2](https://tauri.app) (Rust, system webview)                               |
| Backend  | Rust, in a Cargo workspace (`crates/*`)                                           |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui                             |
| MCP      | [rmcp](https://github.com/modelcontextprotocol/rust-sdk) on axum, Streamable HTTP |
| Tooling  | pnpm workspaces, ESLint, Prettier, Vitest, Clippy, rustfmt                        |

## Repository Layout

```text
apps/desktop/          Tauri app: React UI (src/) and the Rust shell (src-tauri/)
crates/dbrew-core/     Engine-agnostic domain logic in Rust, no Tauri dependency
crates/dbrew-store/    Local SQLite store for app data, keychain, migrations
crates/dbrew-drivers/  Database drivers behind one trait (PostgreSQL, MySQL, MariaDB, SQLite)
crates/dbrew-mcp/      The MCP server inside the app
assets/brand/          Logo, app icon and brand pack
docker/seed/           Seed data for the test databases in compose.yaml
docs/                  Architecture, design, decisions, roadmap and dev guides
changelog.json         Release notes, also shown in the app
```

More detail in [docs/architecture.md](docs/architecture.md).

## Contributing

Contributions are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the
[docs](docs/README.md). Found a bug? [Open an issue](https://github.com/0l1v3rr/dbrew/issues/new)
and paste Settings > About > Copy Diagnostics into it. Please report security issues privately, see
[SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
