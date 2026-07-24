#!/usr/bin/env bash
# curl-validation.sh
# Validates the 5 fix-endpoints of the 5 fundamental fixes
set +e

BASE="http://localhost:18080/api/v1"

echo "=== curl 1: GET /api/v1/models?page_size=1 (检查 camelCase 字段) ==="
curl -s "${BASE}/models?page_size=1" | head -c 2000
echo ""
echo ""

echo "=== curl 2: POST /api/v1/models/recommend (空 capabilities) - 应返回 26 models ==="
curl -s -X POST "${BASE}/models/recommend" \
  -H 'Content-Type: application/json' \
  -d '{"capabilities":[],"limit":2}'
echo ""
echo ""

echo "=== curl 3: POST /api/v1/models/recommend (capabilities=text_to_image) - 应返回过滤后结果 ==="
curl -s -X POST "${BASE}/models/recommend" \
  -H 'Content-Type: application/json' \
  -d '{"capabilities":["text_to_image"],"limit":5}'
echo ""
echo ""

echo "=== curl 4: GET /api/v1/models/1 (检查必不含黑名单字段) ==="
curl -s "${BASE}/models/1" | head -c 2000
echo ""
echo ""

echo "=== curl 5: GET /api/v1/models/1/preview/0 (检查 preview endpoint) ==="
curl -s -o /dev/null -w "HTTP_CODE:%{http_code}\nCONTENT_TYPE:%{content_type}\n" "${BASE}/models/1/preview/0"
echo ""

echo "=== curl 6: GET /api/v1/models?page_size=2 (确保列表端点正常) ==="
curl -s "${BASE}/models?page_size=2" | head -c 1500
echo ""

echo "=== 验证完成 ==="
