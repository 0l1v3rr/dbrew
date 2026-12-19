SET SESSION cte_max_recursion_depth = 100000;

CREATE TABLE page_views (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT,
  path VARCHAR(255) NOT NULL,
  referrer VARCHAR(255),
  duration_ms INT NOT NULL,
  viewed_at DATETIME(6) NOT NULL,
  INDEX page_views_viewed_at_idx (viewed_at),
  CONSTRAINT page_views_customer_fk FOREIGN KEY (customer_id) REFERENCES customers (id)
);

INSERT INTO page_views (customer_id, path, referrer, duration_ms, viewed_at)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 100000)
SELECT
  IF(n % 4 = 0, NULL, 1 + n % 1000),
  ELT(1 + n % 5, '/', '/products', CONCAT('/products/', 1 + n % 50), '/cart', '/checkout'),
  ELT(1 + n % 3, 'https://www.google.com/', 'https://news.ycombinator.com/', NULL),
  (n * 7919) % 60000,
  TIMESTAMP('2025-01-01 00:00:00') + INTERVAL (n * 5) MINUTE
FROM seq;

-- Statistics of a table filled right after CREATE can stay at 0 rows until analyzed.
ANALYZE TABLE page_views;
