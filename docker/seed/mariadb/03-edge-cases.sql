SET NAMES utf8mb4;

CREATE TABLE `Weird Names` (
  `ID` INT PRIMARY KEY,
  `Column With Spaces` VARCHAR(50),
  `select` VARCHAR(50),
  `user` VARCHAR(50),
  `back``tick` VARCHAR(50),
  `quote"inside` VARCHAR(50),
  `ünïcödé` VARCHAR(50),
  `dot.name` VARCHAR(50),
  `CamelCase` VARCHAR(50),
  lowercase VARCHAR(50)
);

INSERT INTO `Weird Names` VALUES
  (1, 'spaces', 'reserved word', 'another reserved word', 'backtick', 'double quote', 'unicode', 'dot', 'camel', 'plain'),
  (2, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);

CREATE TABLE `order` (
  id INT PRIMARY KEY,
  `group` VARCHAR(50) NOT NULL,
  `from` DATE,
  `to` DATE
);

INSERT INTO `order` VALUES (1, 'reserved table name', '2026-01-01', '2026-12-31');

CREATE TABLE audit_log (
  happened_at DATETIME(6) NOT NULL,
  actor VARCHAR(50) NOT NULL,
  action VARCHAR(50) NOT NULL,
  details JSON
) COMMENT = 'No primary key and duplicate rows: edits cannot target one row safely.';

INSERT INTO audit_log VALUES
  ('2026-01-01 10:00:00', 'admin', 'login', NULL),
  ('2026-01-01 10:00:00', 'admin', 'login', NULL),
  ('2026-01-01 10:05:00', 'admin', 'update', '{"table": "products", "id": 1}'),
  ('2026-01-02 08:00:00', 'support', 'refund', '{"order_id": 42, "amount": 19.99}');

CREATE TABLE empty_table (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);

CREATE TABLE single_column (value VARCHAR(50));

INSERT INTO single_column VALUES ('only'), ('one'), ('column');

CREATE TABLE defaults_and_constraints (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code CHAR(3) NOT NULL CHECK (code REGEXP '^[A-Z]{3}$'),
  region VARCHAR(10) NOT NULL,
  quantity INT NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 100),
  discount DECIMAL(5, 2) CHECK (discount >= 0 AND discount <= 100),
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE KEY defaults_and_constraints_code_region (code, region)
);

INSERT INTO defaults_and_constraints (code, region, discount) VALUES
  ('ABC', 'EU', 10), ('ABC', 'US', NULL), ('XYZ', 'EU', 99.99);

DELIMITER //
CREATE PROCEDURE create_wide_table()
BEGIN
  DECLARE n INT DEFAULT 1;
  SET @ddl = 'CREATE TABLE wide_table (id INT PRIMARY KEY';
  WHILE n <= 120 DO
    SET @ddl = CONCAT(@ddl, ', column_', LPAD(n, 3, '0'), ' VARCHAR(12) NOT NULL DEFAULT ''value ', n, '''');
    SET n = n + 1;
  END WHILE;
  SET @ddl = CONCAT(@ddl, ')');
  PREPARE stmt FROM @ddl;
  EXECUTE stmt;
  DEALLOCATE PREPARE stmt;
END //
DELIMITER ;

CALL create_wide_table();
DROP PROCEDURE create_wide_table;

INSERT INTO wide_table (id)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 200)
SELECT n FROM seq;

CREATE TABLE latin1_table (
  id INT PRIMARY KEY,
  name VARCHAR(50) NOT NULL
) CHARACTER SET latin1 COMMENT = 'Legacy charset: text must still decode correctly.';

INSERT INTO latin1_table VALUES (1, 'Café'), (2, 'Ærøskøbing'), (3, 'Straße');

CREATE TABLE myisam_table (
  id INT PRIMARY KEY,
  name VARCHAR(50) NOT NULL
) ENGINE = MyISAM COMMENT = 'No transactions: a failed save cannot be rolled back.';

INSERT INTO myisam_table VALUES (1, 'not transactional');

CREATE SEQUENCE invoice_numbers START WITH 1000 INCREMENT BY 1;

SELECT NEXTVAL(invoice_numbers);

CREATE TABLE versioned_prices (
  sku VARCHAR(32) PRIMARY KEY,
  price DECIMAL(10, 2) NOT NULL
) WITH SYSTEM VERSIONING COMMENT = 'System-versioned: old rows stay queryable with FOR SYSTEM_TIME.';

INSERT INTO versioned_prices VALUES ('SKU-0001', 9.99), ('SKU-0002', 19.99);
UPDATE versioned_prices SET price = 12.99 WHERE sku = 'SKU-0001';

CREATE DATABASE playground;

CREATE TABLE playground.notes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  body TEXT NOT NULL
);

INSERT INTO playground.notes (body) VALUES ('A second database, to test switching databases.');

GRANT ALL PRIVILEGES ON playground.* TO 'dbrew'@'%';
