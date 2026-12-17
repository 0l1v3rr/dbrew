CREATE TABLE page_views (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER REFERENCES customers (id),
  path TEXT NOT NULL,
  referrer TEXT,
  duration_ms INTEGER NOT NULL,
  viewed_at TEXT NOT NULL
);

INSERT INTO page_views (customer_id, path, referrer, duration_ms, viewed_at)
WITH RECURSIVE seq (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM seq WHERE n < 100000)
SELECT
  CASE WHEN n % 4 = 0 THEN NULL ELSE 1 + n % 1000 END,
  CASE n % 5 WHEN 0 THEN '/' WHEN 1 THEN '/products' WHEN 2 THEN '/products/' || (1 + n % 50) WHEN 3 THEN '/cart' ELSE '/checkout' END,
  CASE n % 3 WHEN 0 THEN 'https://www.google.com/' WHEN 1 THEN 'https://news.ycombinator.com/' END,
  (n * 7919) % 60000,
  datetime('2025-01-01 00:00:00', '+' || (n * 5) || ' minutes')
FROM seq;

CREATE INDEX page_views_viewed_at_idx ON page_views (viewed_at);
