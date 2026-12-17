CREATE TABLE all_types (
  id INTEGER PRIMARY KEY,
  label TEXT NOT NULL UNIQUE,
  c_integer INTEGER,
  c_bigint BIGINT,
  c_real REAL,
  c_double DOUBLE,
  c_numeric NUMERIC,
  c_decimal DECIMAL(10, 2),
  c_boolean BOOLEAN,
  c_text TEXT,
  c_varchar VARCHAR(50),
  c_blob BLOB,
  c_date DATE,
  c_datetime DATETIME,
  c_unix_time INTEGER,
  c_julian_day REAL,
  c_json JSON,
  c_uuid UUID,
  c_untyped,
  c_generated_virtual TEXT GENERATED ALWAYS AS (upper(label)) VIRTUAL,
  c_generated_stored INTEGER GENERATED ALWAYS AS (length(label)) STORED
);

INSERT INTO all_types (
  label, c_integer, c_bigint, c_real, c_double, c_numeric, c_decimal, c_boolean, c_text, c_varchar,
  c_blob, c_date, c_datetime, c_unix_time, c_julian_day, c_json, c_uuid, c_untyped
) VALUES
(
  'typical', 123456, 9876543210, 1.5, 2.718281828459045, 1234.5678, 19.99, 1, 'Plain text', 'Hello',
  x'DEADBEEF', '2026-12-17', '2026-12-17 13:45:30.123', 1797515130, 2461392.0730324,
  '{"b": 2, "a": [1, {"c": null}]}', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'untyped text'
),
('nulls', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
  NULL, NULL),
(
  'minimum', -9223372036854775808, -9223372036854775808, -1.7976931348623157e308, -4.9e-324, -1e100,
  -99999999.99, 0, '', '', x'', '0000-01-01', '0000-01-01 00:00:00', -62167219200, 0.0, '{}',
  '00000000-0000-0000-0000-000000000000', 0
),
(
  'maximum', 9223372036854775807, 9223372036854775807, 1.7976931348623157e308, 4.9e-324, 1e100,
  99999999.99, 1, 'zzz', 'zzz', x'FFFFFFFFFFFFFFFF', '9999-12-31', '9999-12-31 23:59:59.999',
  253402300799, 5373484.4999999, '[9223372036854775807, 1e308]',
  'ffffffff-ffff-ffff-ffff-ffffffffffff', 9223372036854775807
),
(
  'special', 0, 0, 9e999, -9e999, 0, 0, NULL, ' ',
  'Line 1' || char(10) || 'Line 2' || char(13, 10) || 'Tab' || char(9) || 'here, back\slash, ''single'' and "double" quotes; DROP TABLE all_types; --',
  x'00FF00', 'not a date', '2026-03-29T02:30:00Z', 0, 0.0, 'null', '', x'00'
),
(
  'unicode', 1, 1, 1, 1, 1, 1, 1,
  '日本語 中文 한국어 Ελληνικά Кириллица עברית مرحبا 👩‍👩‍👧‍👦 🇭🇺 e' || char(769) || ' zero' || char(8203) || 'width',
  'Árvíztűrő tükörfúrógép', CAST('Árvíztűrő 🍺' AS BLOB), '2026-03-29', '2026-03-29 02:30:00',
  1774745400, NULL, '{"emoji": "🍺", "rtl": "مرحبا"}', NULL, '🍺'
),
(
  'long', 1, 1, 1, 1, 1, 1, 1, replace(printf('%.*c', 200000, 'x'), 'x', 'Long text. '),
  printf('%.*c', 50, 'x'), zeroblob(1048576), '2026-01-01', '2026-01-01 00:00:01', 1767225601,
  NULL,
  (WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 2000)
    SELECT json_group_array(json_object('n', n, 'name', 'Item ' || n)) FROM seq),
  NULL, printf('%.*c', 10000, 'y')
),
(
  'js-precision', 1, 9007199254740993, 0.1, 0.30000000000000004, 12345678901234567890.123456789,
  0.1, 1, '9007199254740993', '0.1 + 0.2', x'01', '1970-01-01', '1970-01-01 00:00:00', 0, NULL,
  '{"big": 9007199254740993, "float": 0.30000000000000004}', NULL, 9007199254740993
),
(
  'mixed-affinity', 'not a number', 'also text', 'text in real', x'00FF', '12abc', 'abc', 'yes',
  42, 3.14, 'text in a blob column', 1735689600, 2461041.5, '2025-01-01', 'not a timestamp',
  'not json', 12345, x'CAFE'
);

CREATE TABLE strict_types (
  id INTEGER PRIMARY KEY,
  c_int INT,
  c_integer INTEGER,
  c_real REAL,
  c_text TEXT,
  c_blob BLOB,
  c_any ANY
) STRICT;

INSERT INTO strict_types (c_int, c_integer, c_real, c_text, c_blob, c_any) VALUES
  (1, 2, 3.5, 'text', x'01', 'any text'),
  (NULL, NULL, NULL, NULL, NULL, NULL),
  (-1, 9223372036854775807, -0.0, '', x'', 42),
  (0, 0, 0, '0', x'00', x'00'),
  (1, 1, 1, '1', x'01', 1.5);
