CREATE USER 'dbrew_readonly'@'%' IDENTIFIED BY 'dbrew';
GRANT SELECT, SHOW VIEW ON shop.* TO 'dbrew_readonly'@'%';
GRANT SELECT, SHOW VIEW ON reporting.* TO 'dbrew_readonly'@'%';

-- A role with a member that has its permissions only through it.
CREATE ROLE 'dbrew_reporting';
GRANT SELECT ON reporting.* TO 'dbrew_reporting';
CREATE USER 'dbrew_analyst'@'%' IDENTIFIED BY 'dbrew';
GRANT 'dbrew_reporting' TO 'dbrew_analyst'@'%';
SET DEFAULT ROLE 'dbrew_reporting' FOR 'dbrew_analyst'@'%';

-- Manages users without being root, and may pass on what it can do with one table.
CREATE USER 'dbrew_admin'@'%' IDENTIFIED BY 'dbrew';
GRANT CREATE USER ON *.* TO 'dbrew_admin'@'%';
GRANT SELECT ON mysql.* TO 'dbrew_admin'@'%';
GRANT SELECT ON shop.* TO 'dbrew_admin'@'%';
GRANT SELECT ON shop.orders TO 'dbrew_admin'@'%' WITH GRANT OPTION;
