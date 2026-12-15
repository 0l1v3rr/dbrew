#!/bin/sh
set -e

{
  i=1
  while [ "$i" -le 200 ]; do
    echo "HSET shop:customer:$i email customer$i@example.com name \"Customer $i\" country HU"
    echo "RPUSH shop:cart:$i SKU-000$((i % 9 + 1)) SKU-001$((i % 7))"
    echo "ZADD shop:leaderboard $((i * 13 % 1000)) customer:$i"
    i=$((i + 1))
  done
  echo "SET shop:session:demo customer:1 EX 3600"
  echo "SET shop:feature:new-checkout on"
  echo "SADD shop:tags sale new featured clearance"
  echo "XADD shop:events * type order.placed order_id 1"
  echo "XADD shop:events * type order.paid order_id 1"
} | redis-cli -h redis --pipe
