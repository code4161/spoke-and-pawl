#!/bin/sh
# Starts the built shop on a port and database of its own, runs the browser checks side by side, and stops it. Nothing
# is kept but the pictures. Needs a build and Chrome.
set -u
cd "$(dirname "$0")/.."
port=${PORT:-4630}; out=${1:-test-results}; data=$(mktemp -d); mkdir -p "$out"
export SHOP_URL="http://localhost:$port"
DATA_DIR="$data/shop" SITE_URL="$SHOP_URL" LOCAL_PRODUCTION=1 STAFF_CODE=local-desk npx next start -p "$port" >"$data/shop.log" 2>&1 & shop=$!
trap 'pkill -P "$shop"; kill "$shop" 2>/dev/null' EXIT
tries=0; until curl -sf -o /dev/null "$SHOP_URL/"; do tries=$((tries + 1)); [ "$tries" -lt 60 ] || { cat "$data/shop.log"; exit 1; }; sleep 0.5; done
node e2e/journey.mjs "$out" >"$data/journey" 2>&1 & journey=$!
node e2e/audit.mjs "$out" >"$data/audit" 2>&1 & audit=$!
node e2e/discovery.mjs >"$data/discovery" 2>&1 & discovery=$!
sh e2e/hosts.sh >"$data/hosts" 2>&1 & hosts=$!
failed=0
for job in "$journey" "$audit" "$discovery" "$hosts"; do wait "$job" || failed=1; done
cat "$data/journey" "$data/audit" "$data/discovery" "$data/hosts"
exit "$failed"
