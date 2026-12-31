#!/bin/sh
set -e

size="$(redis-cli DBSIZE)"

# Every time: a restart forgets the ACL user, and keys with a TTL expire.
{
  printf '%s\n' "SET shop:session:demo customer:1 EX 3600"
  printf '%s\n' "SET shop:ttl:one-minute soon EX 60"
  printf '%s\n' "SET shop:ttl:one-day later EX 86400"
  printf '%s\n' "HSET shop:ttl:hash-fields token abc refresh def permanent ghi"
  printf '%s\n' "HEXPIRE shop:ttl:hash-fields 600 FIELDS 2 token refresh"
  printf '%s\n' "ACL SETUSER dbrew_readonly on >dbrew ~* &* +@read +@connection"
} | redis-cli --pipe

if [ "$size" != "0" ]; then
  echo "Redis already seeded"
  exit 0
fi

{
  i=1
  while [ "$i" -le 200 ]; do
    printf '%s\n' "HSET shop:customer:$i email customer$i@example.com name \"Customer $i\" country HU"
    printf '%s\n' "RPUSH shop:cart:$i SKU-000$((i % 9 + 1)) SKU-001$((i % 7))"
    printf '%s\n' "ZADD shop:leaderboard $((i * 13 % 1000)) customer:$i"
    i=$((i + 1))
  done
  printf '%s\n' "SET shop:feature:new-checkout on"
  printf '%s\n' "SADD shop:tags sale new featured clearance"
  printf '%s\n' "XADD shop:events * type order.placed order_id 1"
  printf '%s\n' "XADD shop:events * type order.paid order_id 1"
  printf '%s\n' "XADD shop:events * type order.shipped order_id 1 carrier DHL"
  printf '%s\n' "XGROUP CREATE shop:events workers 0"
  printf '%s\n' "XREADGROUP GROUP workers worker-1 COUNT 2 STREAMS shop:events >"

  printf '%s\n' "SET shop:string:counter 42"
  printf '%s\n' "SET shop:string:float 19.99"
  printf '%s\n' "SET shop:string:empty \"\""
  printf '%s\n' "SET shop:string:json '{\"theme\": \"dark\", \"items\": [1, 2, 3], \"nested\": {\"a\": null}}'"
  printf '%s\n' "SET shop:string:multiline \"Line 1\\nLine 2\\r\\nTab\\there\""
  printf '%s\n' "SET shop:string:unicode \"Árvíztűrő tükörfúrógép 日本語 مرحبا 🍺\""
  printf '%s\n' "SET shop:string:binary \"\\x00\\xff\\xfe\\x01binary\\x00\""
  printf '%s\n' "SET shop:string:html \"<b>bold</b> <script>alert(1)</script>\""
  printf '%s\n' "SET shop:string:big-number 9007199254740993"
  printf '%s\n' "EVAL \"redis.call('SET', KEYS[1], string.rep('Large value. ', 80000))\" 1 shop:string:large"

  printf '%s\n' "SET shop:ttl:persistent forever"

  printf '%s\n' "EVAL \"for i = 1, 5000 do redis.call('HSET', KEYS[1], 'field:' .. i, 'value ' .. i) end\" 1 shop:hash:large"
  printf '%s\n' "EVAL \"for i = 1, 10000 do redis.call('RPUSH', KEYS[1], 'job:' .. i) end\" 1 shop:list:large"
  printf '%s\n' "EVAL \"for i = 1, 5000 do redis.call('SADD', KEYS[1], 'member:' .. i) end\" 1 shop:set:large"
  printf '%s\n' "EVAL \"for i = 1, 5000 do redis.call('ZADD', KEYS[1], i * 1.5, 'player:' .. i) end\" 1 shop:zset:large"
  printf '%s\n' "EVAL \"for i = 1, 10000 do redis.call('SET', 'shop:stock:' .. i, i % 97) end\" 0"

  printf '%s\n' "ZADD shop:zset:special -inf minus-infinity -1.5 negative 0 zero 3.141592653589793 pi +inf infinity"
  printf '%s\n' "SETBIT shop:bitmap:active-days 0 1"
  printf '%s\n' "SETBIT shop:bitmap:active-days 5 1"
  printf '%s\n' "SETBIT shop:bitmap:active-days 100 1"
  printf '%s\n' "PFADD shop:hyperloglog:visitors alice bob carol dave"
  printf '%s\n' "GEOADD shop:geo:stores 19.0402 47.4979 budapest 13.4050 52.5200 berlin -74.0060 40.7128 new-york"
  printf '%s\n' "JSON.SET shop:json:product:1 $ '{\"sku\": \"SKU-0001\", \"price\": 4.75, \"tags\": [\"sale\"], \"stock\": {\"BUD\": 3, \"BER\": 0}, \"discontinued\": null}'"
  printf '%s\n' "TS.CREATE shop:timeseries:cpu LABELS host web-1 metric cpu"
  printf '%s\n' "EVAL \"for i = 0, 999 do redis.call('TS.ADD', KEYS[1], 1767225600000 + i * 60000, (i * 37) % 100) end\" 1 shop:timeseries:cpu"
  printf '%s\n' "BF.ADD shop:bloom:emails customer1@example.com"
  printf '%s\n' "VADD shop:vectorset:products VALUES 3 0.1 0.2 0.3 product:1"
  printf '%s\n' "VADD shop:vectorset:products VALUES 3 0.3 0.2 0.1 product:2"

  printf '%s\n' "SET \"shop:key with spaces\" spaces"
  printf '%s\n' "SET \"shop:ключ:🔑\" unicode-key"
  printf '%s\n' "SET \"shop:binary-key:\\x00\\xff\" binary-key"
  printf '%s\n' "SET shop::empty-segment empty-segment"
  printf '%s\n' "SET shop:trailing-colon: trailing"
  printf '%s\n' "SET shop:a:b:c:d:e:f:g:deep deep"
  printf '%s\n' "EVAL \"redis.call('SET', 'shop:long-key:' .. string.rep('k', 500), 'long key')\" 0"

  printf '%s\n' "SELECT 1"
  printf '%s\n' "SET playground:note \"Database 1, to test the database index setting\""
  printf '%s\n' "SELECT 15"
  printf '%s\n' "SET playground:last-database 15"
} | redis-cli --pipe
