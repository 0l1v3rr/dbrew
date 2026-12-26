CREATE ROLE dbrew_readonly LOGIN PASSWORD 'dbrew';
GRANT USAGE ON SCHEMA public, reporting, inventory TO dbrew_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public, reporting, inventory TO dbrew_readonly;

-- A role with a member that has its permissions only through it.
CREATE ROLE dbrew_reporting;
GRANT USAGE ON SCHEMA reporting TO dbrew_reporting;
GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO dbrew_reporting;
CREATE ROLE dbrew_analyst LOGIN PASSWORD 'dbrew';
GRANT dbrew_reporting TO dbrew_analyst;

-- Manages users without being a superuser, and may pass on what it can do with one table.
CREATE ROLE dbrew_admin LOGIN PASSWORD 'dbrew' CREATEROLE;
GRANT SELECT ON orders TO dbrew_admin WITH GRANT OPTION;
