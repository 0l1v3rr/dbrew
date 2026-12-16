# Roadmap

Rough order, not dates. Each milestone should end with a usable app.

## 0.1: Foundation (done)

- Monorepo, tooling, CI, docs, brand pack, What's New from `changelog.json`.
- Typed IPC (D-012), test setup (D-017), test databases (`compose.yaml`).
- Liquid Glass app icon for macOS 26.

## 0.2: Connections

- Projects and environments in a sidebar, with names, icons and colors. Started: the sidebar,
  drag and drop, project settings and the settings dialog run on demo data.
- `dbrew-drivers` crate with the `Driver` trait (D-020), PostgreSQL as the first driver.
- Add, edit and test a PostgreSQL connection. Secrets in the keychain. Started: the New
  Connection dialog saves and edits every engine with SSH settings, passwords in the keychain
  (D-028). A real Test Connection comes with the driver.
- Local SQLite store (D-014). Done: settings, projects and connections.

## 0.3: Browse

- Schema tree: databases, schemas, tables, columns, indexes.
- Grid prototype (D-015), then a read-only data grid with sorting, filtering and paging.

## 0.4: MCP

- `dbrew mcp` with read-only tools: list connections, describe tables, run SELECT queries (D-011).
- Per-connection AI permissions and an activity log.

## 0.5: Edit

- In-place editing, multi-row changes, copy and paste.
- Pending changes tray with SQL preview, applied in one transaction.

## 0.6: SQL and ERD

- SQL editor with history and snippets.
- ERD view.

## Later

- SSH tunnels, MySQL, SQLite, Redis, themes.
- Auto updates and signed releases (D-P09).
- Crash and error reporting (D-P10).
- End-to-end tests on Linux and Windows CI.
