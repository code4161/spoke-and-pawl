#!/bin/sh
# The languages must work whatever address the server is bound to. Once they did not on 127.0.0.1. Needs a build.
set -u
cd "$(dirname "$0")/.."
failed=0; port=4621; pids=''; data=$(mktemp -d)
trap 'for pid in $pids; do pkill -P "$pid"; kill "$pid"; done 2>/dev/null' EXIT
for host in 127.0.0.1 localhost 0.0.0.0; do
  DATA_DIR="$data/$port" LOCAL_PRODUCTION=1 npx next start -H "$host" -p "$port" >"$data/$port.log" 2>&1 &
  pids="$pids $!"
  tries=0; until curl -sf -o /dev/null "http://127.0.0.1:$port/" || curl -sf -o /dev/null "http://localhost:$port/"; do
    tries=$((tries + 1)); [ "$tries" -lt 40 ] || break; sleep 0.5; done
  for pair in '/fr/parts lang="fr" dir="ltr"' '/he lang="he" dir="rtl"' '/parts lang="en" dir="ltr"'; do
    path=${pair%% *}; want=${pair#* }
    case "$(curl -s -H 'x-locale: ar' "http://localhost:$port$path")" in *"<html $want"*) ;; *) echo "FAIL $host $path"; failed=1;; esac
  done
  port=$((port + 1))
done
[ "$failed" = 0 ] && echo 'PASS languages on three server addresses'
exit "$failed"
