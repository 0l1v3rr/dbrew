# Test Data

`pnpm db:up` seeds the same `shop` dataset into every engine, plus objects that exist only to
break things: every column type, edge-case values, awkward names and large tables. Connection
details are in [development.md](development.md#test-databases). Seeds live in `docker/seed/`, one
folder per engine, files run in name order.

## What Is Seeded

| Object                                    | PG  | MySQL | MariaDB | SQLite | What it tests                                                   |
| ----------------------------------------- | --- | ----- | ------- | ------ | --------------------------------------------------------------- |
| `customers`, `orders`, `order_items`      | yes | yes   | yes     | yes    | Realistic data, FKs, composite PK, unicode and `O'Brien` names  |
| `products`, `categories`, `tags`          | yes | yes   | yes     | yes    | JSON column, self-referencing FK (category tree), many-to-many  |
| `price_history`                           | yes | yes   | yes     | yes    | Filled by a trigger when `products.price` changes               |
| `all_types`                               | yes | yes   | yes     | yes    | One column per type, one row per edge case (see below)          |
| `strict_types`                            |     |       |         | yes    | `STRICT` table next to the loosely typed `all_types`            |
| `"Weird Names"`, `"order"`                | yes | yes   | yes     | yes    | Quoting: spaces, reserved words, quotes, unicode, dots in names |
| `audit_log`                               | yes | yes   | yes     | yes    | No primary key, two identical rows                              |
| `empty_table`, `single_column`            | yes | yes   | yes     | yes    | Empty states, minimal grid                                      |
| `defaults_and_constraints`                | yes | yes   | yes     | yes    | Defaults, CHECK, multi-column UNIQUE, identity/serial           |
| `wide_table`                              | yes | yes   | yes     | yes    | 121 columns, 200 rows: horizontal scrolling                     |
| `page_views`                              | yes | yes   | yes     | yes    | 100,000 rows: paging, sorting, filtering, counts                |
| Views `customer_revenue`, `monthly_sales` | yes | yes   | yes     | yes    | Views (PG: `monthly_sales` is materialized), in `reporting`     |
| `inventory.products`                      | yes |       |         |        | Same table name in two schemas, cross-schema FK                 |
| `metrics` and its partitions              | yes |       |         |        | Partitioned table                                               |
| `invoice_number_seq`, enum and domain     | yes |       |         |        | Standalone sequence, custom types                               |
| `latin1_table`, `myisam_table`            |     | yes   | yes     |        | Legacy charset, a table without transactions                    |
| `invoice_numbers`, `versioned_prices`     |     |       | yes     |        | Sequence, system-versioned table (`FOR SYSTEM_TIME`)            |
| `products_search`                         |     |       |         | yes    | FTS5 virtual table and its shadow tables                        |
| `playground` database                     | yes | yes   | yes     |        | Switching databases                                             |
| `dbrew_readonly` user (password `dbrew`)  | yes | yes   | yes     |        | Permission errors on write (Redis has an ACL user, see below)   |
| `dbrew_reporting` role, `dbrew_analyst`   | yes | yes   | yes     |        | A user that reads `reporting` only through its role             |
| `dbrew_admin` user (password `dbrew`)     | yes | yes   | yes     |        | Manages users without being root, grant option on `orders`      |

`all_types` rows, by `label`:

- `typical`: an ordinary value in every column.
- `nulls`: NULL everywhere (generated columns still have values).
- `minimum` and `maximum`: the type limits (dates in year 4713 BC and 294276, unsigned 64-bit).
- `special`: NaN, Infinity, `infinity` dates, empty strings and arrays, JSON `null` (not SQL NULL),
  binary with null bytes, text with newlines, tabs, quotes, backslashes and SQL.
- `unicode`: CJK, RTL, emoji sequences, a combining accent, a zero-width space, a DST gap time.
- `long`: about 2 MB of text, 1 MB of binary, 2,000-element JSON, 10,000-element array.
- `js-precision`: `9007199254740993` (beyond `Number.MAX_SAFE_INTEGER`), `0.30000000000000004`,
  20-digit decimals.
- MySQL and MariaDB only `zero-dates`: `0000-00-00`, which many drivers reject.
- MariaDB `all_types` has the native `UUID` and `INET6` types instead of MySQL's `BINARY(16)`
  UUID, and `wide_table` uses `VARCHAR(12)` columns: MariaDB refuses rows over 8 KB.
- SQLite only `mixed-affinity`: text in INTEGER columns, a blob in a REAL column, a Unix time in a
  DATE column.

Redis has keys under `shop:*`: every type (string, hash, list, set, sorted set, stream with a
consumer group and pending entries, bitmap, HyperLogLog, geo, JSON, time series, Bloom filter,
vector set), large collections (5,000 to 10,000 members, a 1 MB string), 10,000 `shop:stock:*` keys
for SCAN, TTLs on keys and on single hash fields (every `pnpm db:up` renews them), binary and unicode values and key names. Databases
1 and 15 hold a `playground:*` key each, and the ACL user `dbrew_readonly` can only read.

## Use Cases to Test

### Connect

- Connect to each engine; wrong password, wrong port and a stopped container give clear errors.
- Log in as `dbrew_readonly`; switch to the `playground` database (Redis: database index 1).
- Open the SQLite file, and a missing or non-SQLite file.

### Browse

- Schema tree shows schemas, tables, views, the materialized view, partitions and indexes.
  SQLite FTS shadow tables and `sqlite_sequence` should not clutter the tree.
- `public.products` and `inventory.products` open as different tables.
- Weird names display unescaped and open correctly.
- Structure view: types with length and precision, defaults, CHECK, UNIQUE, FKs, generated columns,
  comments, partial and expression indexes.
- Row counts: MySQL `information_schema` estimates are stale right after seeding.

### Data Grid

- Every `all_types` cell renders: no `[object Object]`, no lost precision, no crash on NaN or
  infinite dates, binary shown as hex, JSON readable, arrays and ranges readable.
- NULL looks different from an empty string, and SQL NULL from JSON `null`.
- Long text and the 1 MB blob do not freeze the grid; multiline text stays in one row.
- Times keep their time zone and microseconds; dates outside 1970 to 2038 show correctly.
- `wide_table` scrolls sideways smoothly; `page_views` pages, sorts and filters without loading all
  rows; `empty_table` shows an empty state.
- Copy cells to a spreadsheet and back, including unicode, tabs, newlines and NULLs.

### Edit and Save

- Edit, insert and delete in `customers`; the SQL preview quotes values and names correctly.
- Editing `"Weird Names"` or `"order"` generates valid SQL.
- Edit a composite-key row in `order_items`.
- `audit_log` (no primary key) and views are read-only or warn before editing.
- Generated columns are read-only; identity, serial and defaults are filled by the database on
  insert.
- A CHECK, UNIQUE or FK violation rolls the whole batch back and shows the error; on
  `myisam_table` the user is told nothing can be rolled back.
- Saving a `products.price` change adds a `price_history` row (trigger side effect).
- MySQL `customers.updated_at` changes by itself on update.
- Writing `9007199254740993` or `0.1` back saves the exact value.
- `dbrew_readonly` gets a permission error, not a crash.

### SQL Editor

- Run queries that return each type, several result sets, no rows, or an error with a position.
- A query on `page_views` without LIMIT does not freeze the app.

### ERD

- `customers`, `orders`, `order_items`, `products`, `categories` (self-reference) and `tags` lay
  out with their relationships; the cross-schema FK shows in PostgreSQL.

### Redis

- Every key type opens in a fitting viewer; unknown module types fall back gracefully.
- SCAN over 10,000 keys pages; key names group by `:` (deep, empty segment, trailing colon).
- Binary values and key names show as escaped bytes and can be copied.
- TTLs count down, `shop:ttl:one-minute` disappears, per-field hash TTLs show.
- Large list, set, hash and sorted set page instead of loading everything.

### MCP

- Schema and query tools return `all_types` without losing precision or breaking JSON output.
- A write through `query`, through a connection without write access, or as `dbrew_readonly`, is
  refused.
- Huge results (`page_views`, the `long` row) are truncated with a note, not sent whole.
