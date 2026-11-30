#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")" && pwd)"
backend_pid=
frontend_pid=
cleanup() {
  if [[ -n "$frontend_pid" ]]; then kill "$frontend_pid" 2>/dev/null || true; fi
  if [[ -n "$backend_pid" ]]; then kill "$backend_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

for port in 8080 5173; do
  if command -v lsof >/dev/null && lsof -tiTCP:"$port" -sTCP:LISTEN >/dev/null; then
    echo "Port $port is already in use. Stop its server before starting another with ./start.sh." >&2
    exit 1
  fi
done

cd "$root/frontend"
if [[ ! -d node_modules || package-lock.json -nt node_modules/.package-lock.json ]]; then
  npm ci
fi

cd "$root/backend"
mkdir -p out
javac -d out src/main/java/com/blabla/horserace/*.java
java -cp out com.blabla.horserace.HorseRaceServer &
backend_pid=$!

for attempt in {1..30}; do
  if curl -fsS http://localhost:8080/api/race/status >/dev/null 2>&1; then break; fi
  if ! kill -0 "$backend_pid" 2>/dev/null; then exit 1; fi
  if [[ "$attempt" -eq 30 ]]; then
    echo "The Java race server did not become ready." >&2
    exit 1
  fi
  sleep .25
done

cd "$root/frontend"
echo "Ghoda Daudh: http://localhost:5173/"
node ./node_modules/vite/bin/vite.js &
frontend_pid=$!
wait "$frontend_pid"
