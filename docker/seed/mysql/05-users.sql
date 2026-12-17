CREATE USER 'dbrew_readonly'@'%' IDENTIFIED BY 'dbrew';
GRANT SELECT, SHOW VIEW ON shop.* TO 'dbrew_readonly'@'%';
GRANT SELECT, SHOW VIEW ON reporting.* TO 'dbrew_readonly'@'%';
