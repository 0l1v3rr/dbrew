CREATE TYPE order_status AS ENUM ('pending', 'paid', 'shipped', 'cancelled');

CREATE TABLE customers (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  country char(2),
  marketing_opt_in boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  price numeric(10, 2) NOT NULL CHECK (price >= 0),
  attributes jsonb NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE orders (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  customer_id bigint NOT NULL REFERENCES customers (id),
  status order_status NOT NULL DEFAULT 'pending',
  placed_at timestamptz NOT NULL,
  note text
);

CREATE INDEX orders_customer_id_idx ON orders (customer_id);

CREATE TABLE order_items (
  order_id bigint NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id bigint NOT NULL REFERENCES products (id),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(10, 2) NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

CREATE INDEX order_items_product_id_idx ON order_items (product_id);

CREATE SCHEMA reporting;

CREATE VIEW reporting.customer_revenue AS
SELECT c.id, c.full_name, coalesce(sum(oi.quantity * oi.unit_price), 0) AS revenue
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled'
LEFT JOIN order_items oi ON oi.order_id = o.id
GROUP BY c.id, c.full_name;

INSERT INTO customers (email, full_name, country, marketing_opt_in, created_at)
SELECT
  'customer' || n || '@example.com',
  'Customer ' || n,
  (ARRAY['HU', 'DE', 'US', 'GB', NULL])[1 + n % 5],
  n % 3 = 0,
  timestamptz '2025-01-01 00:00:00+00' + n * interval '7 hours'
FROM generate_series(1, 1000) AS n;

INSERT INTO products (sku, name, price, attributes, active)
SELECT
  'SKU-' || lpad(n::text, 4, '0'),
  'Product ' || n,
  round((n * 3.75)::numeric, 2),
  jsonb_build_object('color', (ARRAY['red', 'green', 'blue'])[1 + n % 3], 'weight_g', n * 10),
  n % 10 <> 0
FROM generate_series(1, 50) AS n;

INSERT INTO orders (customer_id, status, placed_at, note)
SELECT
  1 + n % 1000,
  (ARRAY['pending', 'paid', 'shipped', 'cancelled']::order_status[])[1 + n % 4],
  timestamptz '2025-06-01 00:00:00+00' + n * interval '90 minutes',
  CASE WHEN n % 7 = 0 THEN 'Leave at the door' END
FROM generate_series(1, 5000) AS n;

INSERT INTO order_items (order_id, product_id, quantity, unit_price)
SELECT o.id, p.id, 1 + (o.id + p.id) % 3, p.price
FROM orders o
JOIN products p ON p.id IN (1 + o.id % 50, 1 + (o.id * 7) % 50);
