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
   hosts the user configured, and to GitHub to check for updates, which can be turned off (D-042).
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
- Duplicate (right-click a connection) adds a closed copy right below it, named `<name> copy` (or
  `copy 2`, `copy 3`), with every setting but no saved password or passphrase.
- Create Database (right-click an open connection, D-054) creates a new, empty database on its
  server: name, encoding, collation, with the SQL on screen. It never connects to one that exists.
  The new database gets a connection right below, with the same settings and saved passwords, which
  opens at once; a MySQL or MariaDB connection without a database lists it itself. Not for SQLite
  (a database is a file) and Redis (its databases are fixed).
- A connection shows its name (default: the database name), engine logo, environment badge and
  host. Opening it shows its schema tree right in the sidebar.
- Production connections get a red accent everywhere.

### Browse

- Schema tree: databases, schemas, tables, views, columns, indexes, foreign keys.
- Structure tab (below).
- Data view with sorting, filtering and paging: a raw SQL filter (what comes after WHERE), sort
  by several columns, hide, reorder and pin columns, a row limit per tab. The total is the
  database's estimate; the button next to it counts the rows the filter leaves (D-052).
- Auto refresh per tab (Off, 5, 10, 30 or 60 s, not saved): the next reload starts that long after
  the last one finished, and it pauses while there are pending changes.

### Keys

- For Redis (D-056), which has keys instead of tables: a click on the database under a connection,
  or Keys in the connection's menu, opens its Keys tab.
- TLS is a switch in the connection settings, off by default (D-057). The certificate is checked
  against the trusted certificates of the system, also through an SSH tunnel, unless Verify
  Certificate is off.
- The keys are grouped by the parts of their names (`shop:cart:1`), about 1,000 at a time with
  Load More. The filter finds a part of a name, or a pattern with `*`, `?` and `[...]`; Enter
  applies it. A select shows the keys of one type only.
- A key shows its type, the time it has left counting down, the memory it takes and its content:
  strings and JSON documents as text (at most the first 1 MiB), lists, sets, hashes, sorted sets and
  streams (newest entry first) as a grid, 500 entries at a time. Hash fields show their own time
  left. Time series, Bloom filters and vector sets show no content yet.
- Editing (D-059): change a text or JSON document in place, and the cells of a list, set, hash or
  sorted set in the grid; add and delete entries (of a stream only delete). Review shows the
  commands before they run. New Key, Rename, Set Expiry and Delete are in the bar above the keys,
  the key's menu and its right-click menu. A key that was changed in the meantime is not
  overwritten, and expiry times are kept. Values that are not text or over 1 MiB are read only.
- Names and values that are not text show their bytes as `\xff`.
- New Query opens a query tab for Redis commands (D-058): one command per line, quoted as in
  `redis-cli`. A map or list shows as rows, a long text such as `INFO` as text. AI clients use the
  same commands through `query` (only what reads) and `execute`.
- The filter and the open key come back with the tab at the next start.

### Structure

- Structure in the right-click menu of a connection, a schema or a table opens the structure tab
  of the connection (D-050), one per connection. With several schemas a select in its toolbar
  switches between them.
- The list: every table and view of the schema with its row estimate, data, index and total size,
  comment and what only its engine knows (PostgreSQL: owner, tablespace, row security; MySQL and
  MariaDB: engine, collation, auto increment, created, updated; SQLite: strict, without rowid).
  Search by name or comment, sort by name, rows or a size.
- A schema has sections (D-053): Tables and Views, Functions, Triggers and Types; a table has
  Columns, Indexes, Foreign Keys, Checks, Triggers, Permissions and Information. Each shows its count.
- Functions and triggers are read only: a list, and the source with what it is (arguments, what
  it returns, language; for a trigger its table, when it runs and the function it calls). The
  search looks into the source too. A click on a function in the sidebar opens it here.
- The values of an enum are listed by a button next to the column's type, and in Types with the
  columns that use them (PostgreSQL; in MySQL an enum belongs to its column).
- A click on a name opens the table: its columns (type, nullable, default, extra such as
  `auto_increment` or `identity always`, comment, key), its indexes (columns, primary or unique,
  method), its foreign keys (a click goes to the referenced table; the rules on update and
  delete) and the information of the list. Open and New Query lead to its data.
- Changes, for what the database user may do: Truncate and Drop for one table or the selected
  ones, Drop for a view, Drop Column for one column or the selected ones. Each shows the SQL that
  will run and asks for the name (the connection name when it is about several things);
  PostgreSQL has a CASCADE checkbox. On a production connection the dialog says so. SQLite has no
  TRUNCATE, so Truncate runs `DELETE FROM`, and the dialog shows that.
- What the user may not do is disabled, and a schema where nothing can be changed shows the
  Read-Only chip. The database has the last word: its message is shown when a change fails.
- PostgreSQL's Truncate also has a RESTART IDENTITY checkbox: new rows are numbered from 1 again.
- Building (D-051): New Table (name, comment, columns with type, default, key, nullable and auto
  increment), Edit Table (name, comment), Add Column and Edit Column (name, type, default,
  nullable, comment), Add Index (plain, unique, or the primary key when there is none) and Add
  Foreign Key (table, column pairs, what happens on delete and update). A form shows its SQL while
  it is filled in, and a failed one stays open with the database's message. Indexes and foreign
  keys are dropped from their right-click menu. A new or renamed table opens.
- SQLite can only add, rename and drop columns of an existing table: Edit Column offers the name
  only, and there is no Add Foreign Key or primary key after the table was created.
- Checks: the conditions every row must meet, with Add Check (condition, optional name) and Drop
  Check. SQLite only lists them.
- Count Rows: the calculator button next to the rows of a table or view, or its right-click
  menu, counts them exactly (D-052). Another click stops it. Information counts by itself.
- Not built yet, on purpose: see Structure extras in [ideas.md](ideas.md).

### Users and Permissions

- For PostgreSQL, MySQL and MariaDB (D-055). No superuser is needed, only the right to do it: what
  the user of the connection may not change is disabled, and the database has the last word.
- Users (right-click a connection) opens a tab with the users and roles of the server, without the
  ones that came with it. New User and Edit: name, host (MySQL, MariaDB), password, connection
  limit, password expiry (PostgreSQL), log in, create databases, manage users, superuser
  (PostgreSQL, for a superuser). A role is a set of permissions for several users.
- Generate makes a password of 24 letters, digits and underscores, shown and ready to copy. The SQL
  on screen has it masked.
- A user has Permissions, Member Of (its roles) and Settings. Permissions is a grid of checkboxes
  for one schema: the database or server, the schema, and each table. PostgreSQL also has Future
  Tables (what the user of the connection creates later) and All Tables, which ticks every table.
  The All column ticks a whole row, and its head the whole grid (never every database of a server).
- The Permissions section of a table in the Structure tab is the same grid with every user.
- Ticks stay pending until Review shows the SQL and it runs. They survive looking at another
  part of the tab, and closing the tab asks first.
- A dimmed tick is inherited (a role, a wider grant, the owner, a superuser): it says from where
  and is changed there.
- When a user gets a table in a PostgreSQL schema it cannot reach, the review offers USAGE on it.
- Drop User asks for the name. PostgreSQL refuses while the user owns something or has permissions;
  a checkbox takes those back and hands over what it owns in this database first.

### Data Grid

- Spreadsheet-like, as good as AG Grid: in-place editing, multi-row editing, range selection,
  copy and paste (also to and from spreadsheets).
- With more than one cell selected, the bottom bar shows Count, and Sum and Average of the number
  cells, summed exactly as decimals. Text and NULL cells count but are left out of Sum and Average.
  A narrow bar shows only Sum and Avg; hovering shows all three.
- Create, update, duplicate and delete rows. Values are edited as text (D-035).
- The editor of a cell fits its column (D-061): a list for enums and booleans, a calendar under the
  text of a date, a dialog with a JSON editor. Everything else is a text field.
- A foreign key cell has an arrow that opens the row it points to, in the tab of its table, with
  a filter on that row (D-062). A filter that tab had is replaced; its pending edits stay.
- Edits stay pending until Save. A tab with pending changes shows a dot, and closing it asks
  before the changes are thrown away.
- A view, a table without a primary key or a read-only database user is shown read-only.

### Safe Changes

- Edits collect as pending changes. Review SQL shows the statements with their values before they
  are saved. On a production connection Save always shows them first (D-060).
- Delete Rows shows its SQL and asks for the name of the table, on every connection.
- A query tab asks before it runs an UPDATE or DELETE without a WHERE, on every connection.
- Everything is applied in one transaction.

### Command Palette

- `Cmd/Ctrl+K` from anywhere, also from the SQL editor, except while a dialog is open. Search in the
  sidebar opens it too: it replaced a field that filtered the tree.
- Finds open tabs, the tables and views of every open connection, all connections, and the actions New
  Query, Structure, New Connection, New Project and Settings. Once something is typed it also offers
  the structure of every table it finds; "structure orders" gives only that. Every word has to be in the name, the
  connection, the schema, the project or the database; an exact name comes first.
- A connection opens its Structure tab, or its Keys tab on Redis, and connects when it is closed.

### SQL Editor

- A query tab per connection: a Monaco editor above a result grid, with a split that can be
  dragged. Run executes the statement under the cursor or the selection, with completion of table
  and column names (D-039).
- Any SQL the database user may run is allowed. Rows show in the grid, a change shows the rows it
  affected. The text is kept with the tab. Stop cancels a running statement.
- A tab opened on a table has sample buttons (SELECT \*, SELECT, INSERT, UPDATE, DELETE) that
  add a statement for that table to the editor. UPDATE and DELETE filter on the primary key with a
  placeholder value, so they change nothing until you fill it in.
- Planned: history and snippets per project, Stop, saved `.sql` files.

### ERD

- View Diagram in the right-click menu of a connection opens a diagram tab (D-045): every table
  with its fields and a line from each foreign key to the key it points to. Badges mark primary
  (PK), foreign (FK) and unique (UK) keys, indexed fields (IX) and fields that take NULL; the
  header shows the table's row estimate. The ends of a line show the relation in crow's foot notation (many or one on the child, one
  or zero-or-one on the parent).
- A canvas like Figma or Miro: scroll moves, pinch or Cmd/Ctrl+scroll zooms at the pointer, a
  drag on the background or with the middle button moves, a drag on a table moves the table.
- Hovering a line, a key or a table header colors its relations and dims the others; a card shows
  the field, its type and its relations with their type.
- Toolbar: search (a table that matches by name shows whole, otherwise only its matching fields),
  All Fields or Keys Only, the Tables picker to hide and show tables, zoom, Fit to Screen, Auto
  Layout and Save Image (a PNG of the whole diagram, not only the visible part).
- Double-click a table to open it. Right-click a table for Open, New Query, Copy Name and Hide
  Table; right-click the background for the canvas actions.
- A diagram opens fitted to the screen, or at 85% from its top left corner when fitting would make
  it smaller. Keys Only keeps primary, foreign and unique keys.
- Table positions, hidden tables and the mode are kept with the tab. Views are not shown.
- Ideas for later are in [ideas.md](ideas.md) (Diagram extras).

### MCP Server

- While DBrew is open it runs an MCP server on this machine only (`http://127.0.0.1:7480/mcp`,
  D-041). Settings > MCP has the switch, the port, the token and a ready setup for Claude Code,
  Cursor, Codex and any other client that speaks MCP over HTTP.
- Tools: list the connections, describe a schema (columns, types, primary and foreign keys), run
  a read-only query, run a change. So "take product 1234 from Shop Production and create it in my
  local database" is one prompt: a query on one connection, an insert on the other.
- Create a database (D-054): `create_database` creates a new one on the server of a connection and
  gives back the connection to it. Needs read and write access.
- The ER diagram as an image (D-049): "show me the diagram of the shop database". All tables or
  some, every column or only the keys, drawn like the diagram tab. The AI gets the image and the
  path of a full-size PNG for the user.
- Tools for the workspace (D-048): list, create and update projects, with an icon, and create and
  update connections, in a project or not. A connection opens in the connection form, filled in:
  the user checks it, types the password and saves.
- Per-connection AI access (none, schema only, read, read and write), read by default. The
  database itself refuses a write in a read-only query. A change on a production connection waits
  until the user allows it in DBrew, with the SQL on screen.
- Passwords and keys never pass through the AI. Every call is logged and visible in Settings >
  MCP.

### Themes and Brand

- Light and dark, plus custom themes. See [design.md](design.md).

## Non-Goals

- Cloud features: hosted databases, accounts, team sync, sharing.
- Being a full administration suite. Users and permissions are in (D-055); server monitoring is not.
- Supporting every database. Four engines, done well.

More ideas, not yet planned, are in [ideas.md](ideas.md).
