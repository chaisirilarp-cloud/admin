#!/usr/bin/env bash
# สร้างฐานข้อมูลทดสอบ (fams_test) ใหม่ทุกครั้ง แล้วรัน integration tests
# ไม่แตะฐานข้อมูลหลัก — ใช้ชื่อฐานข้อมูลแยก <db>_test เสมอ
set -euo pipefail
cd "$(dirname "$0")/.."
BASE_URL="${DATABASE_URL:-$(grep ^DATABASE_URL .env | cut -d'"' -f2)}"
DB_NAME="$(echo "$BASE_URL" | sed -E 's#.*/([^/?]+)(\?.*)?$#\1#')"
TEST_DB="${DB_NAME}_test"
export DATABASE_URL="$(echo "$BASE_URL" | sed -E "s#/${DB_NAME}(\?|\$)#/${TEST_DB}\1#")"
ADMIN_URL="$(echo "$BASE_URL" | sed -E "s#/${DB_NAME}(\?.*)?\$#/postgres#")"
export UPLOAD_DIR="${UPLOAD_DIR:-./uploads-test}"
export AUTH_SECRET="${AUTH_SECRET:-test-secret-test-secret-test-secret-xx}"
case "$TEST_DB" in *_test) ;; *) echo "refusing: not a test db"; exit 1;; esac
psql "$ADMIN_URL" -q -c "DROP DATABASE IF EXISTS \"$TEST_DB\" WITH (FORCE)" -c "CREATE DATABASE \"$TEST_DB\""
npx prisma migrate deploy >/dev/null
npx tsx prisma/seed.ts
npx tsx --test --test-concurrency=1 tests/*.test.ts
