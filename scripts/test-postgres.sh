#!/bin/sh
# Runs the many-people-at-once tests on a throwaway Postgres in Docker. Nothing is kept.
set -eu
cd "$(dirname "$0")/.."
IMAGE=postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325
password=$(openssl rand -hex 16)
box=$(docker run -d --rm --tmpfs /var/lib/postgresql/data -e POSTGRES_PASSWORD="$password" -p 127.0.0.1::5432 "$IMAGE")
trap 'docker stop -t 1 "$box" >/dev/null' EXIT
port=$(docker port "$box" 5432/tcp | sed 's/.*://')
# The image starts Postgres once to set itself up. Only the second start listens on the network.
tries=0
until docker exec "$box" pg_isready -q -h 127.0.0.1 -U postgres; do
  tries=$((tries + 1)); [ "$tries" -lt 60 ] || { echo 'Postgres did not start.' >&2; exit 1; }
  sleep 0.5
done
server=postgres://postgres:$password@127.0.0.1:$port
docker exec "$box" createdb -U postgres shop
DATABASE_URL=$server/shop node scripts/setup-db.ts
DATABASE_URL=$server/shop node scripts/setup-db.ts
TEST_DATABASE_URL=$server/postgres node --test test/postgres.test.ts
