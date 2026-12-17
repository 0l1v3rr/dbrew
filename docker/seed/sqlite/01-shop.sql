CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  parent_id INTEGER REFERENCES categories (id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  full_name TEXT NOT NULL,
  country TEXT CHECK (length(country) = 2),
  marketing_opt_in INTEGER NOT NULL DEFAULT 0 CHECK (marketing_opt_in IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category_id INTEGER REFERENCES categories (id),
  price NUMERIC NOT NULL CHECK (price >= 0),
  attributes TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(attributes)),
  active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE tags (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE product_tags (
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, tag_id)
) WITHOUT ROWID;

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  customer_id INTEGER NOT NULL REFERENCES customers (id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
  placed_at TEXT NOT NULL,
  note TEXT
);

CREATE INDEX orders_customer_id_idx ON orders (customer_id);
CREATE INDEX orders_pending_idx ON orders (placed_at) WHERE status = 'pending';

CREATE TABLE order_items (
  order_id INTEGER NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products (id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

CREATE INDEX order_items_product_id_idx ON order_items (product_id);

CREATE TABLE price_history (
  id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  old_price NUMERIC NOT NULL,
  new_price NUMERIC NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TRIGGER products_price_history
AFTER UPDATE OF price ON products
WHEN OLD.price IS NOT NEW.price
BEGIN
  INSERT INTO price_history (product_id, old_price, new_price) VALUES (OLD.id, OLD.price, NEW.price);
END;

CREATE VIEW customer_revenue AS
SELECT c.id, c.full_name, coalesce(sum(oi.quantity * oi.unit_price), 0) AS revenue
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled'
LEFT JOIN order_items oi ON oi.order_id = o.id
GROUP BY c.id, c.full_name;

CREATE VIEW monthly_sales AS
SELECT strftime('%Y-%m-01', o.placed_at) AS month, count(DISTINCT o.id) AS orders, sum(oi.quantity * oi.unit_price) AS revenue
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
WHERE o.status <> 'cancelled'
GROUP BY 1;

INSERT INTO categories (id, parent_id, name, slug) VALUES
  (1, NULL, 'Electronics', 'electronics'),
  (2, 1, 'Phones', 'phones'),
  (3, 1, 'Laptops', 'laptops'),
  (4, 3, 'Gaming Laptops', 'gaming-laptops'),
  (5, NULL, 'Home', 'home'),
  (6, 5, 'Kitchen', 'kitchen'),
  (7, NULL, 'Books', 'books');

INSERT INTO customers (email, full_name, country, marketing_opt_in, created_at)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 1000)
SELECT
  'customer' || n || '@example.com',
  'Customer ' || n,
  CASE n % 5 WHEN 0 THEN 'HU' WHEN 1 THEN 'DE' WHEN 2 THEN 'US' WHEN 3 THEN 'GB' END,
  n % 3 = 0,
  datetime('2025-01-01 00:00:00', '+' || (n * 7) || ' hours')
FROM seq;

INSERT INTO customers (email, full_name, country) VALUES
  ('conan.obrien@example.com', 'Conan O''Brien', 'US'),
  ('zoe@example.com', 'Zoë Śmigielska-Łukasik', 'PL'),
  ('bruce.lee@example.com', '李小龍', 'HK'),
  ('rtl@example.com', 'مريم الحسيني', NULL),
  ('UPPER.CASE@EXAMPLE.COM', 'Upper Case Email', 'DE');

INSERT INTO products (sku, name, category_id, price, attributes, active)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 50)
SELECT
  'SKU-' || printf('%04d', n),
  'Product ' || n,
  CASE WHEN n % 8 = 0 THEN NULL ELSE 1 + n % 7 END,
  round(n * 3.75, 2),
  json_object('color', CASE n % 3 WHEN 0 THEN 'red' WHEN 1 THEN 'green' ELSE 'blue' END, 'weight_g', n * 10),
  n % 10 <> 0
FROM seq;

INSERT INTO tags (name) VALUES ('sale'), ('new'), ('featured'), ('clearance');

INSERT INTO product_tags (product_id, tag_id)
SELECT p.id, t.id
FROM products p
JOIN tags t ON (p.id + t.id) % 3 = 0;

INSERT INTO orders (public_id, customer_id, status, placed_at, note)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 5000)
SELECT
  printf('00000000-0000-4000-8000-%012d', n),
  1 + n % 1000,
  CASE n % 4 WHEN 0 THEN 'pending' WHEN 1 THEN 'paid' WHEN 2 THEN 'shipped' ELSE 'cancelled' END,
  datetime('2025-06-01 00:00:00', '+' || (n * 90) || ' minutes'),
  CASE WHEN n % 7 = 0 THEN 'Leave at the door' END
FROM seq;

INSERT INTO order_items (order_id, product_id, quantity, unit_price)
SELECT o.id, p.id, 1 + (o.id + p.id) % 3, p.price
FROM orders o
JOIN products p ON p.id IN (1 + o.id % 50, 1 + (o.id * 7) % 50);

UPDATE products SET price = price + 1 WHERE id <= 3;
