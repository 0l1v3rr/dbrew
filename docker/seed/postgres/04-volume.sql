CREATE TABLE page_views (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_id bigint REFERENCES customers (id),
  path text NOT NULL,
  referrer text,
  duration_ms integer NOT NULL,
  viewed_at timestamptz NOT NULL
);

INSERT INTO page_views (customer_id, path, referrer, duration_ms, viewed_at)
SELECT
  CASE WHEN n % 4 = 0 THEN NULL ELSE 1 + n % 1000 END,
  (ARRAY['/', '/products', '/products/' || (1 + n % 50), '/cart', '/checkout'])[1 + n % 5],
  (ARRAY['https://www.google.com/', 'https://news.ycombinator.com/', NULL])[1 + n % 3],
  (n * 7919) % 60000,
  timestamptz '2025-01-01 00:00+00' + n * interval '5 minutes'
FROM generate_series(1, 100000) AS n;

CREATE INDEX page_views_viewed_at_idx ON page_views (viewed_at);
