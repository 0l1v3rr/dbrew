SET NAMES utf8mb4;

SET SESSION max_recursive_iterations = 10000;

CREATE TABLE categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  parent_id INT,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  CONSTRAINT categories_parent_fk FOREIGN KEY (parent_id) REFERENCES categories (id) ON DELETE SET NULL
);

CREATE TABLE customers (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(255) NOT NULL,
  country CHAR(2) COMMENT 'ISO 3166-1 alpha-2 code, NULL when unknown.',
  marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)
) COMMENT = 'Everyone who signed up, with or without orders.';

CREATE TABLE products (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  sku VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  category_id INT,
  price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
  attributes JSON NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT products_category_fk FOREIGN KEY (category_id) REFERENCES categories (id)
);

CREATE TABLE tags (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE product_tags (
  product_id BIGINT NOT NULL,
  tag_id INT NOT NULL,
  PRIMARY KEY (product_id, tag_id),
  CONSTRAINT product_tags_product_fk FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT product_tags_tag_fk FOREIGN KEY (tag_id) REFERENCES tags (id) ON DELETE CASCADE
);

CREATE TABLE orders (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  public_id CHAR(36) NOT NULL UNIQUE,
  customer_id BIGINT NOT NULL,
  status ENUM('pending', 'paid', 'shipped', 'cancelled') NOT NULL DEFAULT 'pending',
  placed_at DATETIME(6) NOT NULL,
  note TEXT,
  INDEX orders_status_placed_at_idx (status, placed_at),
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

CREATE TABLE price_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  product_id BIGINT NOT NULL,
  old_price DECIMAL(10, 2) NOT NULL,
  new_price DECIMAL(10, 2) NOT NULL,
  changed_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT price_history_product_fk FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) COMMENT = 'Filled by a trigger whenever products.price changes.';

CREATE TRIGGER products_price_history
AFTER UPDATE ON products
FOR EACH ROW
INSERT INTO price_history (product_id, old_price, new_price)
SELECT OLD.id, OLD.price, NEW.price FROM DUAL WHERE OLD.price <> NEW.price;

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
  CONCAT('customer', n, '@example.com'),
  CONCAT('Customer ', n),
  ELT(1 + n % 5, 'HU', 'DE', 'US', 'GB', NULL),
  n % 3 = 0,
  TIMESTAMP('2025-01-01 00:00:00') + INTERVAL (n * 7) HOUR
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
  CONCAT('SKU-', LPAD(n, 4, '0')),
  CONCAT('Product ', n),
  IF(n % 8 = 0, NULL, 1 + n % 7),
  ROUND(n * 3.75, 2),
  JSON_OBJECT('color', ELT(1 + n % 3, 'red', 'green', 'blue'), 'weight_g', n * 10),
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

UPDATE products SET price = price + 1 WHERE id <= 3;

CREATE DATABASE reporting;

CREATE VIEW reporting.customer_revenue AS
SELECT c.id, c.full_name, COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS revenue
FROM shop.customers c
LEFT JOIN shop.orders o ON o.customer_id = c.id AND o.status <> 'cancelled'
LEFT JOIN shop.order_items oi ON oi.order_id = o.id
GROUP BY c.id, c.full_name;

CREATE VIEW reporting.monthly_sales AS
SELECT DATE_FORMAT(o.placed_at, '%Y-%m-01') AS month, COUNT(DISTINCT o.id) AS orders, SUM(oi.quantity * oi.unit_price) AS revenue
FROM shop.orders o
JOIN shop.order_items oi ON oi.order_id = o.id
WHERE o.status <> 'cancelled'
GROUP BY 1;

GRANT ALL PRIVILEGES ON reporting.* TO 'dbrew'@'%';
