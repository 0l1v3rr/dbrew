SET SESSION cte_max_recursion_depth = 10000;

CREATE TABLE customers (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(255) NOT NULL,
  country CHAR(2),
  marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
);

CREATE TABLE products (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  sku VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
  attributes JSON NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE orders (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  public_id CHAR(36) NOT NULL UNIQUE,
  customer_id BIGINT NOT NULL,
  status ENUM('pending', 'paid', 'shipped', 'cancelled') NOT NULL DEFAULT 'pending',
  placed_at DATETIME(6) NOT NULL,
  note TEXT,
  CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES customers (id)
);

CREATE TABLE order_items (
  order_id BIGINT NOT NULL,
  product_id BIGINT NOT NULL,
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price DECIMAL(10, 2) NOT NULL,
  PRIMARY KEY (order_id, product_id),
  CONSTRAINT order_items_order_fk FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
  CONSTRAINT order_items_product_fk FOREIGN KEY (product_id) REFERENCES products (id)
);

INSERT INTO customers (email, full_name, country, marketing_opt_in, created_at)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 1000)
SELECT
  CONCAT('customer', n, '@example.com'),
  CONCAT('Customer ', n),
  ELT(1 + n % 5, 'HU', 'DE', 'US', 'GB', NULL),
  n % 3 = 0,
  TIMESTAMP('2025-01-01 00:00:00') + INTERVAL (n * 7) HOUR
FROM seq;

INSERT INTO products (sku, name, price, attributes, active)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 50)
SELECT
  CONCAT('SKU-', LPAD(n, 4, '0')),
  CONCAT('Product ', n),
  ROUND(n * 3.75, 2),
  JSON_OBJECT('color', ELT(1 + n % 3, 'red', 'green', 'blue'), 'weight_g', n * 10),
  n % 10 <> 0
FROM seq;

INSERT INTO orders (public_id, customer_id, status, placed_at, note)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 5000)
SELECT
  UUID(),
  1 + n % 1000,
  ELT(1 + n % 4, 'pending', 'paid', 'shipped', 'cancelled'),
  TIMESTAMP('2025-06-01 00:00:00') + INTERVAL (n * 90) MINUTE,
  IF(n % 7 = 0, 'Leave at the door', NULL)
FROM seq;

INSERT INTO order_items (order_id, product_id, quantity, unit_price)
SELECT o.id, p.id, 1 + (o.id + p.id) % 3, p.price
FROM orders o
JOIN products p ON p.id IN (1 + o.id % 50, 1 + (o.id * 7) % 50);

CREATE DATABASE reporting;

CREATE VIEW reporting.customer_revenue AS
SELECT c.id, c.full_name, COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS revenue
FROM shop.customers c
LEFT JOIN shop.orders o ON o.customer_id = c.id AND o.status <> 'cancelled'
LEFT JOIN shop.order_items oi ON oi.order_id = o.id
GROUP BY c.id, c.full_name;

GRANT ALL PRIVILEGES ON reporting.* TO 'dbrew'@'%';
