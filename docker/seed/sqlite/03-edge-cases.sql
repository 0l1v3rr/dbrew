CREATE TABLE "Weird Names" (
  "ID" INTEGER PRIMARY KEY,
  "Column With Spaces" TEXT,
  "select" TEXT,
  "user" TEXT,
  "quote""inside" TEXT,
  "ünïcödé" TEXT,
  "dot.name" TEXT,
  "CamelCase" TEXT,
  lowercase TEXT
);

INSERT INTO "Weird Names" VALUES
  (1, 'spaces', 'reserved word', 'another reserved word', 'double quote', 'unicode', 'dot', 'camel', 'plain'),
  (2, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);

CREATE TABLE "order" (
  id INTEGER PRIMARY KEY,
  "group" TEXT NOT NULL,
  "from" TEXT,
  "to" TEXT
);

INSERT INTO "order" VALUES (1, 'reserved table name', '2026-01-01', '2026-12-31');

CREATE TABLE audit_log (
  happened_at TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT
);

INSERT INTO audit_log VALUES
  ('2026-01-01 10:00:00', 'admin', 'login', NULL),
  ('2026-01-01 10:00:00', 'admin', 'login', NULL),
  ('2026-01-01 10:05:00', 'admin', 'update', '{"table": "products", "id": 1}'),
  ('2026-01-02 08:00:00', 'support', 'refund', '{"order_id": 42, "amount": 19.99}');

CREATE TABLE empty_table (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE single_column (value TEXT);

INSERT INTO single_column VALUES ('only'), ('one'), ('column');

CREATE TABLE defaults_and_constraints (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL CHECK (length(code) = 3 AND code = upper(code)),
  region TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 100),
  discount NUMERIC CHECK (discount >= 0 AND discount <= 100),
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (code, region)
);

INSERT INTO defaults_and_constraints (code, region, discount) VALUES
  ('ABC', 'EU', 10), ('ABC', 'US', NULL), ('XYZ', 'EU', 99.99);

CREATE TABLE wide_table (
  id INTEGER PRIMARY KEY,
  column_001 TEXT NOT NULL DEFAULT 'value 1', column_002 TEXT NOT NULL DEFAULT 'value 2', column_003 TEXT NOT NULL DEFAULT 'value 3',
  column_004 TEXT NOT NULL DEFAULT 'value 4', column_005 TEXT NOT NULL DEFAULT 'value 5', column_006 TEXT NOT NULL DEFAULT 'value 6',
  column_007 TEXT NOT NULL DEFAULT 'value 7', column_008 TEXT NOT NULL DEFAULT 'value 8', column_009 TEXT NOT NULL DEFAULT 'value 9',
  column_010 TEXT NOT NULL DEFAULT 'value 10', column_011 TEXT NOT NULL DEFAULT 'value 11', column_012 TEXT NOT NULL DEFAULT 'value 12',
  column_013 TEXT NOT NULL DEFAULT 'value 13', column_014 TEXT NOT NULL DEFAULT 'value 14', column_015 TEXT NOT NULL DEFAULT 'value 15',
  column_016 TEXT NOT NULL DEFAULT 'value 16', column_017 TEXT NOT NULL DEFAULT 'value 17', column_018 TEXT NOT NULL DEFAULT 'value 18',
  column_019 TEXT NOT NULL DEFAULT 'value 19', column_020 TEXT NOT NULL DEFAULT 'value 20', column_021 TEXT NOT NULL DEFAULT 'value 21',
  column_022 TEXT NOT NULL DEFAULT 'value 22', column_023 TEXT NOT NULL DEFAULT 'value 23', column_024 TEXT NOT NULL DEFAULT 'value 24',
  column_025 TEXT NOT NULL DEFAULT 'value 25', column_026 TEXT NOT NULL DEFAULT 'value 26', column_027 TEXT NOT NULL DEFAULT 'value 27',
  column_028 TEXT NOT NULL DEFAULT 'value 28', column_029 TEXT NOT NULL DEFAULT 'value 29', column_030 TEXT NOT NULL DEFAULT 'value 30',
  column_031 TEXT NOT NULL DEFAULT 'value 31', column_032 TEXT NOT NULL DEFAULT 'value 32', column_033 TEXT NOT NULL DEFAULT 'value 33',
  column_034 TEXT NOT NULL DEFAULT 'value 34', column_035 TEXT NOT NULL DEFAULT 'value 35', column_036 TEXT NOT NULL DEFAULT 'value 36',
  column_037 TEXT NOT NULL DEFAULT 'value 37', column_038 TEXT NOT NULL DEFAULT 'value 38', column_039 TEXT NOT NULL DEFAULT 'value 39',
  column_040 TEXT NOT NULL DEFAULT 'value 40', column_041 TEXT NOT NULL DEFAULT 'value 41', column_042 TEXT NOT NULL DEFAULT 'value 42',
  column_043 TEXT NOT NULL DEFAULT 'value 43', column_044 TEXT NOT NULL DEFAULT 'value 44', column_045 TEXT NOT NULL DEFAULT 'value 45',
  column_046 TEXT NOT NULL DEFAULT 'value 46', column_047 TEXT NOT NULL DEFAULT 'value 47', column_048 TEXT NOT NULL DEFAULT 'value 48',
  column_049 TEXT NOT NULL DEFAULT 'value 49', column_050 TEXT NOT NULL DEFAULT 'value 50', column_051 TEXT NOT NULL DEFAULT 'value 51',
  column_052 TEXT NOT NULL DEFAULT 'value 52', column_053 TEXT NOT NULL DEFAULT 'value 53', column_054 TEXT NOT NULL DEFAULT 'value 54',
  column_055 TEXT NOT NULL DEFAULT 'value 55', column_056 TEXT NOT NULL DEFAULT 'value 56', column_057 TEXT NOT NULL DEFAULT 'value 57',
  column_058 TEXT NOT NULL DEFAULT 'value 58', column_059 TEXT NOT NULL DEFAULT 'value 59', column_060 TEXT NOT NULL DEFAULT 'value 60',
  column_061 TEXT NOT NULL DEFAULT 'value 61', column_062 TEXT NOT NULL DEFAULT 'value 62', column_063 TEXT NOT NULL DEFAULT 'value 63',
  column_064 TEXT NOT NULL DEFAULT 'value 64', column_065 TEXT NOT NULL DEFAULT 'value 65', column_066 TEXT NOT NULL DEFAULT 'value 66',
  column_067 TEXT NOT NULL DEFAULT 'value 67', column_068 TEXT NOT NULL DEFAULT 'value 68', column_069 TEXT NOT NULL DEFAULT 'value 69',
  column_070 TEXT NOT NULL DEFAULT 'value 70', column_071 TEXT NOT NULL DEFAULT 'value 71', column_072 TEXT NOT NULL DEFAULT 'value 72',
  column_073 TEXT NOT NULL DEFAULT 'value 73', column_074 TEXT NOT NULL DEFAULT 'value 74', column_075 TEXT NOT NULL DEFAULT 'value 75',
  column_076 TEXT NOT NULL DEFAULT 'value 76', column_077 TEXT NOT NULL DEFAULT 'value 77', column_078 TEXT NOT NULL DEFAULT 'value 78',
  column_079 TEXT NOT NULL DEFAULT 'value 79', column_080 TEXT NOT NULL DEFAULT 'value 80', column_081 TEXT NOT NULL DEFAULT 'value 81',
  column_082 TEXT NOT NULL DEFAULT 'value 82', column_083 TEXT NOT NULL DEFAULT 'value 83', column_084 TEXT NOT NULL DEFAULT 'value 84',
  column_085 TEXT NOT NULL DEFAULT 'value 85', column_086 TEXT NOT NULL DEFAULT 'value 86', column_087 TEXT NOT NULL DEFAULT 'value 87',
  column_088 TEXT NOT NULL DEFAULT 'value 88', column_089 TEXT NOT NULL DEFAULT 'value 89', column_090 TEXT NOT NULL DEFAULT 'value 90',
  column_091 TEXT NOT NULL DEFAULT 'value 91', column_092 TEXT NOT NULL DEFAULT 'value 92', column_093 TEXT NOT NULL DEFAULT 'value 93',
  column_094 TEXT NOT NULL DEFAULT 'value 94', column_095 TEXT NOT NULL DEFAULT 'value 95', column_096 TEXT NOT NULL DEFAULT 'value 96',
  column_097 TEXT NOT NULL DEFAULT 'value 97', column_098 TEXT NOT NULL DEFAULT 'value 98', column_099 TEXT NOT NULL DEFAULT 'value 99',
  column_100 TEXT NOT NULL DEFAULT 'value 100', column_101 TEXT NOT NULL DEFAULT 'value 101', column_102 TEXT NOT NULL DEFAULT 'value 102',
  column_103 TEXT NOT NULL DEFAULT 'value 103', column_104 TEXT NOT NULL DEFAULT 'value 104', column_105 TEXT NOT NULL DEFAULT 'value 105',
  column_106 TEXT NOT NULL DEFAULT 'value 106', column_107 TEXT NOT NULL DEFAULT 'value 107', column_108 TEXT NOT NULL DEFAULT 'value 108',
  column_109 TEXT NOT NULL DEFAULT 'value 109', column_110 TEXT NOT NULL DEFAULT 'value 110', column_111 TEXT NOT NULL DEFAULT 'value 111',
  column_112 TEXT NOT NULL DEFAULT 'value 112', column_113 TEXT NOT NULL DEFAULT 'value 113', column_114 TEXT NOT NULL DEFAULT 'value 114',
  column_115 TEXT NOT NULL DEFAULT 'value 115', column_116 TEXT NOT NULL DEFAULT 'value 116', column_117 TEXT NOT NULL DEFAULT 'value 117',
  column_118 TEXT NOT NULL DEFAULT 'value 118', column_119 TEXT NOT NULL DEFAULT 'value 119', column_120 TEXT NOT NULL DEFAULT 'value 120'
);

INSERT INTO wide_table (id)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 200)
SELECT n FROM seq;

CREATE VIRTUAL TABLE products_search USING fts5 (sku, name);

INSERT INTO products_search (sku, name) SELECT sku, name FROM products;
