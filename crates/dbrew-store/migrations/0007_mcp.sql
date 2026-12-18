ALTER TABLE connections ADD COLUMN ai_access TEXT NOT NULL DEFAULT 'read';

CREATE TABLE mcp_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    client TEXT,
    connection TEXT,
    tool TEXT NOT NULL,
    statement TEXT,
    ok INTEGER NOT NULL,
    outcome TEXT NOT NULL,
    duration_ms INTEGER NOT NULL
);
