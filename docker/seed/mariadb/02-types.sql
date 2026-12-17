SET NAMES utf8mb4;
SET SESSION max_recursive_iterations = 10000;

CREATE TABLE all_types (
  id INT AUTO_INCREMENT PRIMARY KEY,
  label VARCHAR(50) NOT NULL UNIQUE,
  c_tinyint TINYINT,
  c_tinyint_unsigned TINYINT UNSIGNED,
  c_smallint SMALLINT,
  c_mediumint MEDIUMINT,
  c_int INT,
  c_int_unsigned INT UNSIGNED,
  c_bigint BIGINT,
  c_bigint_unsigned BIGINT UNSIGNED,
  c_decimal DECIMAL(65, 30),
  c_float FLOAT,
  c_double DOUBLE,
  c_bit BIT(8),
  c_boolean BOOLEAN,
  c_char CHAR(5),
  c_varchar VARCHAR(50),
  c_tinytext TINYTEXT,
  c_text TEXT,
  c_mediumtext MEDIUMTEXT,
  c_longtext LONGTEXT,
  c_binary BINARY(4),
  c_varbinary VARBINARY(64),
  c_blob BLOB,
  c_longblob LONGBLOB,
  c_uuid UUID,
  c_inet6 INET6,
  c_date DATE,
  c_time TIME(6),
  c_datetime DATETIME(6),
  c_timestamp TIMESTAMP(6) NULL,
  c_year YEAR,
  c_enum ENUM('sad', 'ok', 'happy'),
  c_set SET('red', 'green', 'blue'),
  c_json JSON,
  c_point POINT,
  c_polygon POLYGON,
  c_geometry GEOMETRY,
  c_latin1 VARCHAR(50) CHARACTER SET latin1,
  c_case_sensitive VARCHAR(50) COLLATE utf8mb4_bin,
  c_generated_virtual VARCHAR(60) AS (UPPER(label)) VIRTUAL,
  c_generated_stored INT AS (CHAR_LENGTH(label)) STORED
) COMMENT = 'One column per type, one row per edge case (see the label column).';

INSERT INTO all_types (
  label, c_tinyint, c_tinyint_unsigned, c_smallint, c_mediumint, c_int, c_int_unsigned, c_bigint,
  c_bigint_unsigned, c_decimal, c_float, c_double, c_bit, c_boolean, c_char, c_varchar, c_tinytext,
  c_text, c_mediumtext, c_longtext, c_binary, c_varbinary, c_blob, c_longblob, c_uuid,
  c_date, c_time, c_datetime, c_timestamp, c_year, c_enum, c_set, c_json, c_point, c_polygon,
  c_geometry, c_latin1, c_case_sensitive
) VALUES
(
  'typical', 42, 200, 1234, 123456, 123456, 3000000000, 9876543210, 9876543210, 1234.5678,
  1.5, 2.718281828459045, b'10101010', TRUE, 'abc', 'Hello', 'Tiny text', 'Plain text',
  'Medium text', 'Long text', 0xDEADBEEF, 0xCAFE, 0x0102, 0x0304,
  'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '2026-12-17', '13:45:30.123456',
  '2026-12-17 13:45:30.123456', '2026-12-17 13:45:30.123456', 2026, 'happy', 'red,blue',
  '{"b": 2, "a": [1, {"c": null}]}', ST_GeomFromText('POINT(1.5 2.5)'),
  ST_GeomFromText('POLYGON((0 0, 1 0, 1 1, 0 1, 0 0))'), ST_GeomFromText('LINESTRING(0 0, 1 1)'),
  'Café', 'CaseSensitive'
),
('nulls', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
  NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
  NULL, NULL, NULL, NULL, NULL, NULL),
(
  'minimum', -128, 0, -32768, -8388608, -2147483648, 0, -9223372036854775808, 0,
  -99999999999999999999999999999999999.999999999999999999999999999999, -3.402823466e38,
  -1.7976931348623157e308, b'00000000', FALSE, '', '', '', '', '', '', 0x00000000, '', '', '',
  '00000000-0000-0000-0000-000000000000', '1000-01-01', '-838:59:59.000000',
  '1000-01-01 00:00:00.000000', '1970-01-01 00:00:01.000000', 1901, 'sad', '', '{}',
  ST_GeomFromText('POINT(-180 -90)'), ST_GeomFromText('POLYGON((0 0, 0 0, 0 0, 0 0))'),
  ST_GeomFromText('POINT(0 0)'), '', ''
),
(
  'maximum', 127, 255, 32767, 8388607, 2147483647, 4294967295, 9223372036854775807,
  18446744073709551615, 99999999999999999999999999999999999.999999999999999999999999999999,
  3.402823466e38, 1.7976931348623157e308, b'11111111', TRUE, 'zzzzz', REPEAT('z', 50),
  REPEAT('z', 255), REPEAT('z', 1000), REPEAT('z', 1000), REPEAT('z', 1000), 0xFFFFFFFF,
  REPEAT(0xFF, 64), REPEAT(0xFF, 64), REPEAT(0xFF, 64),
  'ffffffff-ffff-ffff-ffff-ffffffffffff', '9999-12-31', '838:59:59.000000',
  '9999-12-31 23:59:59.999999', '2038-01-19 03:14:07.999999', 2155, 'happy', 'red,green,blue',
  '[9223372036854775807, 1e308]', ST_GeomFromText('POINT(180 90)'),
  ST_GeomFromText('POLYGON((0 0, 1e10 0, 1e10 1e10, 0 0))'),
  ST_GeomFromText('MULTIPOINT((0 0), (1 1), (2 2))'), REPEAT('z', 50), REPEAT('Z', 50)
),
(
  'special', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -0.0, b'00000001', NULL, '  ', ' ', '', '',
  'Line 1\nLine 2\r\nTab\there, back\\slash, ''single'' and "double" quotes; DROP TABLE all_types; --',
  '', 0x00FF00FF, 0x00, 0x00FF00, 0x00, UUID(), '2026-03-29', '00:00:00', '2026-03-29 02:30:00',
  NULL, 0, 'ok', 'green', 'null', ST_GeomFromText('POINT(0 0)'),
  ST_GeomFromText('POLYGON((0 0, 1 1, 2 0, 0 0))'), ST_GeomFromText('GEOMETRYCOLLECTION EMPTY'),
  ' ', 'a'
),
(
  'unicode', 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, b'00000010', TRUE, 'ÁÉÍÓÚ', 'Árvíztűrő tükörfúrógép',
  '日本語', CONCAT('日本語 中文 한국어 Ελληνικά Кириллица עברית مرحبا 👩‍👩‍👧‍👦 🇭🇺 e', _utf8mb4 0xCC81, ' zero', _utf8mb4 0xE2808B, 'width'),
  'Ünïcödé', 'Ünïcödé', 0x00000001, CONVERT('Árvíztűrő 🍺' USING utf8mb4), CONVERT('🍺' USING utf8mb4),
  0x01, UUID(), '2026-03-29', '02:30:00', '2026-03-29 02:30:00',
  '2026-03-29 00:59:59', 2026, 'ok', 'red', '{"emoji": "🍺", "rtl": "مرحبا"}',
  ST_GeomFromText('POINT(19.04 47.5)'), ST_GeomFromText('POLYGON((0 0, 1 0, 0 1, 0 0))'),
  ST_GeomFromText('POINT(0 0)'), 'Ærøskøbing', 'ünïcödé'
),
(
  'long', 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, b'01010101', TRUE, 'long', REPEAT('x', 50),
  REPEAT('x', 255), REPEAT('Long text. ', 5000), REPEAT('Long text. ', 50000),
  REPEAT('Long text. ', 100000), 0x00000002, REPEAT(0xAB, 64), REPEAT(0xAB, 60000),
  REPEAT(0xAB, 1048576), UUID(), '2026-01-01', '00:00:01', '2026-01-01 00:00:01',
  '2026-01-01 00:00:01', 2026, 'sad', 'blue',
  (WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 2000)
    SELECT JSON_ARRAYAGG(JSON_OBJECT('n', n, 'name', CONCAT('Item ', n))) FROM seq),
  ST_GeomFromText('POINT(0 0)'), ST_GeomFromText('POLYGON((0 0, 1 0, 1 1, 0 0))'),
  ST_GeomFromText('POINT(0 0)'), REPEAT('x', 50), REPEAT('x', 50)
),
(
  'js-precision', 1, 1, 1, 1, 1, 1, 9007199254740993, 18446744073709551615,
  12345678901234567890.123456789, 0.1, 0.30000000000000004, b'10000000', TRUE, 'js',
  '0.1 + 0.2', '9007199254740993', '9007199254740993', '', '', 0x00000003, 0x01, 0x01, 0x01,
  UUID(), '1970-01-01', '23:59:59.999999', '1970-01-01 00:00:00',
  '1970-01-01 00:00:01', 1970, 'ok', 'red',
  '{"big": 9007199254740993, "float": 0.30000000000000004}', ST_GeomFromText('POINT(0.1 0.2)'),
  ST_GeomFromText('POLYGON((0 0, 0.1 0, 0 0.2, 0 0))'), ST_GeomFromText('POINT(0 0)'), '0', '0'
);

UPDATE all_types SET c_inet6 = CASE label
  WHEN 'typical' THEN '2001:db8::1'
  WHEN 'minimum' THEN '::'
  WHEN 'maximum' THEN 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff'
  WHEN 'special' THEN '::ffff:192.0.2.1'
END;

SET SESSION sql_mode = 'ALLOW_INVALID_DATES';

INSERT INTO all_types (label, c_date, c_datetime, c_timestamp, c_year)
VALUES ('zero-dates', '0000-00-00', '0000-00-00 00:00:00', '0000-00-00 00:00:00', 0000);
