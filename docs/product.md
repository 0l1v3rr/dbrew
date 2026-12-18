# Product

## Why DBrew Exists

Oliver uses DBeaver daily and finds it heavy, busy and hard on the eyes. Connecting to databases,
looking at data and editing it should feel calm and fast. DBrew is a hobby and learning project:
it is fine that similar tools exist (see [research.md](research.md)). The goal is a tool we enjoy
using, built well.

## Vision

A clean, lightweight desktop database client where the AI is a first-class user. You should be able
to tell your AI client "connect to my XYZ production database and show me yesterday's failed
orders", and it works in one prompt, safely.

DBrew is **not** trying to be a full DBA suite or a phpMyAdmin clone. Clean UI and MCP come first.

## Principles

1. **Local only.** Everything stays on the user's machine: connections, history, settings and
   query results. No cloud database, no accounts, no sync, no telemetry. Passwords and keys live in
   the OS keychain. The MCP server is a local process. DBrew only talks to the databases and SSH
   hosts the user configured (and, later, to GitHub to check for updates, which can be turned off).
2. **Clean over complete.** Fewer, better features. Calm UI, keyboard first.
3. **Safe by default.** Production is always visibly marked and read-only for the AI unless the user
   allows more. Changes show their SQL before they run.
4. **Free and open source.** MIT licensed.

## Target User

Developers who work with a handful of projects, each with dev, test and prod databases, and who
use AI coding tools such as Claude Code.

## Core Features

### Connections

- Engines: PostgreSQL, MySQL, MariaDB, SQLite and Redis. Drivers are built in, no driver downloads
  (D-016). Engines without a driver yet are listed as Coming Soon and cannot be picked (D-034).
- Save connections, including SSH tunnel settings. The tunnel opens automatically on connect.
- Sidebar grouped by **project**, each with a name, website and icon (a local image, or the site's
  favicon on request, D-027), and **environments** inside it, for example "XYZ" with dev, test and
  prod connections. A project is optional: connections can also sit outside any project.
- Connections and projects are reordered and moved between projects with drag and drop (D-026).
- A connection shows its name (default: the database name), engine logo, environment badge and
  host. Opening it shows its schema tree right in the sidebar.
- Production connections get a red accent everywhere.

### Browse

- Schema tree: databases, schemas, tables, views, columns, indexes, foreign keys.
- Table structure view.
- Data view with sorting, filtering and paging: a raw SQL filter (what comes after WHERE), sort
  by several columns, hide, reorder and pin columns, a row limit per tab.

### Data Grid

- Spreadsheet-like, as good as AG Grid: in-place editing, multi-row editing, range selection,
  copy and paste (also to and from spreadsheets).
- Create, update, duplicate and delete rows. Values are edited as text (D-035).
- A view, a table without a primary key or a read-only database user is shown read-only.

### Safe Changes

- Edits collect as pending changes. Before saving, the user can preview the generated SQL.
- Everything is applied in one transaction.

### SQL Editor

- A query tab per connection: a Monaco editor above a result grid, with a split that can be
  dragged. Run executes the statement under the cursor or the selection, with completion of table
  and column names (D-039).
- Any SQL the database user may run is allowed. Rows show in the grid, a change shows the rows it
  affected. The text is kept with the tab. Stop cancels a running statement.
- A tab opened on a table has sample buttons (SELECT \*, SELECT, INSERT, UPDATE, DELETE) that
  add a statement for that table to the editor.
- Planned: history and snippets per project, Stop, saved `.sql` files.

### ERD

- A good-looking, live, auto-laid-out diagram of the schema. Click a relationship to see the join.

### MCP Server

- While DBrew is open it runs an MCP server on this machine only (`http://127.0.0.1:7480/mcp`,
  D-041). Settings > MCP has the switch, the port, the token and a ready setup for Claude Code,
  Cursor and any other client that speaks MCP over HTTP.
- Tools: list the connections, describe a schema (columns, types, primary and foreign keys), run
  a read-only query, run a change. So "take product 1234 from Shop Production and create it in my
  local database" is one prompt: a query on one connection, an insert on the other.
- Per-connection AI access (none, schema only, read, read and write), read by default. The
  database itself refuses a write in a read-only query. A change on a production connection waits
  until the user allows it in DBrew, with the SQL on screen.
- Passwords and keys never pass through the AI. Every call is logged and visible in Settings >
  MCP.
- Planned: one-prompt connections. The AI creates a connection draft and DBrew asks for the
  password in its own window.

### Themes and Brand

- Light and dark, plus custom themes. See [design.md](design.md).

## Non-Goals

- Cloud features: hosted databases, accounts, team sync, sharing.
- Being a full administration suite (user management, backups, server monitoring).
- Supporting every database. Four engines, done well.

More ideas, not yet planned, are in [ideas.md](ideas.md).
