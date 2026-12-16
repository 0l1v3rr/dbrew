CREATE TABLE projects (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    url TEXT,
    icon TEXT,
    position INTEGER NOT NULL
);

CREATE TABLE connections (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT REFERENCES projects (id),
    position INTEGER NOT NULL,
    name TEXT,
    engine TEXT NOT NULL,
    environment TEXT,
    config TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX connections_project_id ON connections (project_id);
