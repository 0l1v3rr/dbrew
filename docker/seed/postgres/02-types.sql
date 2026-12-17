CREATE TYPE mood AS ENUM ('sad', 'ok', 'happy');
CREATE TYPE address AS (street text, city text, zip text);
CREATE DOMAIN email AS text CHECK (VALUE ~ '^[^@\s]+@[^@\s]+$');

CREATE TABLE all_types (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  label text NOT NULL UNIQUE,
  c_smallint smallint,
  c_integer integer,
  c_bigint bigint,
  c_numeric numeric(30, 10),
  c_numeric_any numeric,
  c_real real,
  c_double double precision,
  c_money money,
  c_boolean boolean,
  c_char char(5),
  c_varchar varchar(50),
  c_text text,
  c_bytea bytea,
  c_date date,
  c_time time,
  c_timetz timetz,
  c_timestamp timestamp,
  c_timestamptz timestamptz,
  c_interval interval,
  c_uuid uuid,
  c_json json,
  c_jsonb jsonb,
  c_xml xml,
  c_inet inet,
  c_cidr cidr,
  c_macaddr macaddr,
  c_point point,
  c_polygon polygon,
  c_int4range int4range,
  c_tstzrange tstzrange,
  c_int_array integer[],
  c_text_array text[],
  c_matrix integer[][],
  c_bit bit(8),
  c_varbit varbit(16),
  c_tsvector tsvector,
  c_enum mood,
  c_composite address,
  c_domain email,
  c_generated_stored text GENERATED ALWAYS AS (upper(label)) STORED,
  c_generated_virtual integer GENERATED ALWAYS AS (length(label)) VIRTUAL
);

COMMENT ON TABLE all_types IS 'One column per type, one row per edge case (see the label column).';

INSERT INTO all_types (
  label, c_smallint, c_integer, c_bigint, c_numeric, c_numeric_any, c_real, c_double, c_money,
  c_boolean, c_char, c_varchar, c_text, c_bytea, c_date, c_time, c_timetz, c_timestamp,
  c_timestamptz, c_interval, c_uuid, c_json, c_jsonb, c_xml, c_inet, c_cidr, c_macaddr, c_point,
  c_polygon, c_int4range, c_tstzrange, c_int_array, c_text_array, c_matrix, c_bit, c_varbit,
  c_tsvector, c_enum, c_composite, c_domain
) VALUES
(
  'typical', 42, 123456, 9876543210, 1234.5678, 3.14159, 1.5, 2.718281828459045, 19.99,
  true, 'abc', 'Hello', 'Plain text', '\xdeadbeef', '2026-12-17', '13:45:30', '13:45:30+01',
  '2026-12-17 13:45:30.123456', '2026-12-17 13:45:30.123456+01', '1 year 2 mons 3 days 04:05:06',
  'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', '{"b": 2, "a": 1}', '{"b": 2, "a": [1, {"c": null}]}',
  '<order id="1"><item>Coffee</item></order>', '192.168.1.10', '10.0.0.0/8', '08:00:2b:01:02:03',
  '(1.5,2.5)', '((0,0),(1,0),(1,1),(0,1))', '[1,10)', '[2026-01-01 00:00+00,2026-02-01 00:00+00)',
  '{1,2,3}', '{"red","green with space","quote\"inside"}', '{{1,2},{3,4}}', B'10101010', B'101',
  to_tsvector('english', 'The quick brown fox jumps'), 'happy',
  ROW('1 Main St', 'Budapest', '1011'), 'someone@example.com'
),
('nulls', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
  NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
  NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
(
  'minimum', -32768, -2147483648, -9223372036854775808, -99999999999999999999.9999999999, -1e-100,
  -3.4e38, -1.7976931348623157e308, -92233720368547758.08, false, '', '', '', '\x',
  '4713-01-01 BC', '00:00:00', '00:00:00+15:59', '4713-01-01 00:00:00 BC',
  '4713-01-01 00:00:00+00 BC', '-178000000 years', '00000000-0000-0000-0000-000000000000',
  '0', '-1', '<a/>', '0.0.0.0', '0.0.0.0/0', '00:00:00:00:00:00', '(-1e300,-1e300)',
  '((0,0),(0,0),(0,0))', '(,0)', '(,2000-01-01 00:00+00]', '{-2147483648}', '{""}', '{{0}}',
  B'00000000', B'', to_tsvector('simple', ''), 'sad', ROW(NULL, NULL, NULL), 'a@b'
),
(
  'maximum', 32767, 2147483647, 9223372036854775807, 99999999999999999999.9999999999, 1e100,
  3.4e38, 1.7976931348623157e308, 92233720368547758.07, true, 'zzzzz', repeat('z', 50),
  repeat('z', 50), '\xffffffffffffffff', '5874897-12-31', '24:00:00', '24:00:00-15:59',
  '294276-12-31 23:59:59.999999', '294276-12-31 23:59:59.999999+00', '178000000 years',
  'ffffffff-ffff-ffff-ffff-ffffffffffff', '1e308', '9223372036854775807',
  '<deep><a><b><c><d>end</d></c></b></a></deep>', 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff',
  '2001:db8::/32', 'ff:ff:ff:ff:ff:ff', '(1e300,1e300)', '((0,0),(1e10,0),(1e10,1e10))', '[0,)',
  '[2000-01-01 00:00+00,)', '{2147483647}', '{"z"}', '{{9,9},{9,9}}', B'11111111',
  B'1111111111111111', to_tsvector('english', 'zebra'), 'happy', ROW('Z', 'Z', 'Z'),
  'z@z.zz'
),
(
  'special', 0, 0, 0, 'NaN', 'Infinity', 'NaN', '-Infinity', 0, NULL, '  ', ' ',
  E'Line 1\nLine 2\r\nTab\there, back\\slash, ''single'' and "double" quotes; DROP TABLE all_types; --',
  '\x00ff00', 'infinity', '12:00:00', '12:00:00+05:45', '-infinity', 'infinity', '0',
  '00000000-0000-0000-0000-000000000001', 'null', '{}', NULL, '::1', '::/0', '00:00:00:00:00:01',
  '(0,0)', '((0,0),(1,1),(2,0))', 'empty', 'empty', '{}', '{}', '{}', B'00000001', B'',
  ''::tsvector, 'ok', ROW('', '', ''), 'x@y'
),
(
  'unicode', 1, 1, 1, 1, 1, 1, 1, 1, true, 'ÁÉÍÓÚ', 'Árvíztűrő tükörfúrógép',
  E'日本語 中文 한국어 Ελληνικά Кириллица עברית مرحبا 👩‍👩‍👧‍👦 🇭🇺 é ​ zero width',
  convert_to('Árvíztűrő 🍺', 'UTF8'), '2026-03-29', '02:30:00', '02:30:00+02',
  '2026-03-29 02:30:00', '2026-03-29 00:59:59+00', '1 day', gen_random_uuid(),
  '{"emoji": "🍺", "text": "Ünïcödé"}', '{"emoji": "🍺", "rtl": "مرحبا"}',
  '<p lang="hu">Árvíztűrő</p>', '10.0.0.1', '10.0.0.0/24', '08:00:2b:01:02:04', '(0,0)',
  '((0,0),(1,0),(0,1))', '[5,6)', NULL, '{1}', '{"🍺","ü","مرحبا"}', '{{1}}', B'00000010', B'1',
  to_tsvector('simple', 'Árvíztűrő tükörfúrógép'), 'ok', ROW('Fő utca 1', 'Győr', '9021'),
  'ünï@cödé.hu'
),
(
  'long', 1, 1, 1, 1, 1, 1, 1, 1, true, 'long', repeat('x', 50), repeat('Long text. ', 20000),
  decode(repeat('ab', 1048576), 'hex'), '2026-01-01', '00:00:01', '00:00:01+00',
  '2026-01-01 00:00:01', '2026-01-01 00:00:01+00', '1 second', gen_random_uuid(),
  (SELECT json_agg(json_build_object('n', n, 'name', 'Item ' || n)) FROM generate_series(1, 2000) n),
  (SELECT jsonb_object_agg('key_' || n, n) FROM generate_series(1, 2000) n),
  ('<list>' || repeat('<item>x</item>', 5000) || '</list>')::xml, '10.0.0.2', '10.0.0.0/16',
  '08:00:2b:01:02:05', '(0,0)', '((0,0),(1,0),(1,1))', '[1,1000000)', NULL,
  (SELECT array_agg(n) FROM generate_series(1, 10000) n),
  (SELECT array_agg('value ' || n) FROM generate_series(1, 1000) n), '{{1,2,3},{4,5,6},{7,8,9}}',
  B'01010101', B'0101010101010101', to_tsvector('english', repeat('lorem ipsum dolor ', 500)),
  'sad', ROW(repeat('street ', 100), 'City', '0000'), 'long@example.com'
),
(
  'js-precision', 1, 1, 9007199254740993, 0.1000000001, 12345678901234567890.123456789,
  0.1, 0.30000000000000004, 0.01, true, 'js', '0.1 + 0.2', '9007199254740993',
  '\x01', '1970-01-01', '23:59:59.999999', '23:59:59.999999+00', '1970-01-01 00:00:00',
  '1969-12-31 23:59:59.999999+00', '0.000001 seconds', gen_random_uuid(),
  '{"big": 9007199254740993, "float": 0.30000000000000004}',
  '{"big": 9007199254740993, "float": 0.30000000000000004}', '<n>9007199254740993</n>',
  '127.0.0.1', '127.0.0.0/8', '08:00:2b:01:02:06', '(0.1,0.2)', '((0,0),(0.1,0),(0,0.2))',
  '[1,2)', NULL, '{2147483647,-2147483648}', '{"0","00","false","null"}', '{{0}}', B'10000000',
  B'1', to_tsvector('simple', '9007199254740993'), 'ok', ROW('0', '0', '0'), 'n@n.n'
);
