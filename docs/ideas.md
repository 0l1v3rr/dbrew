# Ideas

The inbox. Anyone can add a line. When an idea gets planned, move it to the roadmap.

Format: `- **Name:** one sentence. (date, who)`

- **MCP extras:** a stdio bridge so a client can start DBrew itself, a `copy_rows` tool that
  moves rows between two connections without sending them through the AI, row estimates in
  `describe_schema`, connections named by "Project / Name" instead of an id, a setup snippet for
  Codex and other clients, an activity list that updates live and can be filtered, "always allow
  this client on this connection" in the approval dialog. (2026-12-18, Claude)
- **Data masking:** blur emails, phones and tokens on screen and in MCP results for prod.
  (2026-12-15, Oliver)
- **Schema diff:** compare two environments and generate the migration SQL. (2026-12-15, Oliver)
- **Redis extras:** delete a group of keys, the expiry of a hash field, add to a stream, completion of commands and key names, a warning before `FLUSHALL`, `MONITOR` and
  `SUBSCRIBE` in a tab of their own, New Query on a key, a CA file and client certificates for TLS, Cluster and Sentinel, consumer groups of a stream, content of time series and
  vector sets. (2026-12-31, Claude)
- **Quick charts:** chart a query result in one click. (2026-12-15, Oliver)
- **Driver plugins:** extra engines as separate driver processes, like Tabularis does, if people ask
  for engines beyond the built-in four. Installed on demand when an engine is first picked, with a
  Settings tab to manage them. Worth it only for a driver that is very large or needs a vendor
  client we may not ship (Oracle, DuckDB); it needs a download source, which D-013 does not allow
  today. (2026-12-15 and 2026-12-17, Oliver)
- **Structure extras, worth building:** the DDL of a table (`SHOW CREATE TABLE`, `pg_get_viewdef`)
  to read and copy; partitions under their parent instead of among the tables; foreign keys,
  checks and column comments in the New Table form (the only way to add a key or check on
  SQLite); Drop Table in the sidebar menu,
  which is still a placeholder. (2026-12-24, Claude)
- **Structure extras, rarely needed:** the size of each index (to find a large one nobody uses),
  the per-column collation, sequences, VACUUM, ANALYZE and OPTIMIZE (servers do this on their
  own; useful after a very large delete or import), changing any column on SQLite by rebuilding
  the table, auto increment on an existing column, the position of a new MySQL column, partial,
  expression and descending indexes and their method, export of the structure as SQL, a schema's
  own actions (create, drop, comment), an MCP tool for the sizes. (2026-12-24, Claude)
- **Database extras:** list the databases of a server and open another one in one click, drop and
  rename a database, its owner, ICU locales on PostgreSQL. (2026-12-25, Claude)
- **Backups:** back up and restore a database from DBrew; planned for soon. (2026-12-26, Oliver)
- **Users extras:** permissions on columns, functions and sequences, row security policies, passing
  on the grant option, MySQL's partial revokes (a grid shows the wider grant without them) and
  password expiry, copy the permissions of one user to another, permissions of `PUBLIC` as a user of
  its own, Redis ACL users. (2026-12-26, Claude)
- **SQLite extras:** edit tables without a primary key by their rowid, a New Database button that creates a file, attached databases in the tree. (2026-12-21,
  Claude)
- **Engine requests:** an issue template for "Support a new database" for the link in the New
  Connection dialog, and a guide on how to add an engine. (2026-12-16, Oliver)
- **Engine picker groups:** group the engines (SQL, key-value, files) and add a search once there
  are many. (2026-12-16, Oliver)
- **Saved SSH tunnels:** name a bastion once (in Settings or a project) and pick it in the SSH tab,
  for several databases behind one server. Until then each connection has its own settings
  (D-033). (2026-12-17, Oliver)
- **Query tab extras:** Run All, format SQL, open and save `.sql` files, a tab per result of a
  script, export the result. (2026-12-18, Oliver and Claude)
- **Diagram extras:** a minimap, copy the image to the clipboard and export as SVG, remember the
  layout per connection after the tab is closed, one diagram per schema, views in the diagram,
  focus on a table and its neighbors,
  right-angle lines, a legend for the line ends, colors, groups and notes, export as DBML or
  DDL, click a relation to get the JOIN in a query tab. (2026-12-19, Claude)
- **One session per query tab:** keep a connection per tab so BEGIN, SET and temporary tables
  last between runs, like psql. Today every run is a session of its own (D-039). (2026-12-18,
  Claude)
- **Filter history:** the last filters per table with arrow up, and saved filters per project.
  (2026-12-17, Claude)
- **Export and copy as:** the current rows or selection as CSV, JSON or INSERT statements.
  (2026-12-17, Claude)
- **Table view extras:** distinct count of a selection in the bottom bar, remember columns and sort
  per table. (2026-12-17, Claude)
- **SSH extras:** read `~/.ssh/known_hosts` and `~/.ssh/config`, jump hosts, the SSH agent on
  Windows, one SSH session shared by the connections of a bastion, a list of trusted servers to
  review and forget. (2026-12-17, Claude)
- **Quit with unsaved changes:** ask before the app closes while a tab has pending changes. Closing
  the tab asks already. (2026-12-17, Claude)
- **Confirm writes in a query tab on production:** ask before any statement that changes something,
  if the question for a missing `WHERE` turns out not to be enough (D-060). (2027-01-01, Claude)
- **Navigation extras:** breadcrumbs after following a foreign key, the rows that point to a row, a
  foreign key in a query result, binary keys on MySQL and SQLite (the filter compares text), more
  actions in the command palette, saved queries in it once there are some. (2027-01-01, Claude)
- **Cell editor extras:** a list with several choices for a MySQL `SET`, arrays, the cell inspector of
  the gallery in the table view for long texts. (2027-01-01, Claude)
