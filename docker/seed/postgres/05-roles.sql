CREATE ROLE dbrew_readonly LOGIN PASSWORD 'dbrew';
GRANT USAGE ON SCHEMA public, reporting, inventory TO dbrew_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public, reporting, inventory TO dbrew_readonly;
