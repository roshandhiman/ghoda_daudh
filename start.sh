#!/bin/bash
# ── BLA BLA PIXEL DERBY – Start Java Backend + React Frontend ──
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"

echo ""
echo "  BLA BLA PIXEL DERBY (Java Multithreading + React Pixel UI)"
echo "  ============================================================"
echo ""

# 1. Stop any stale server on :8080, compile & run pure JDK 17 backend
lsof -ti :8080 | xargs kill 2>/dev/null || true
for i in {1..10}; do
  lsof -ti :8080 >/dev/null 2>&1 || break
  sleep 0.2
done

echo "▶ Compiling Java backend..."
cd "$ROOT/backend"
mkdir -p out
javac -d out src/main/java/com/blabla/horserace/*.java

echo "▶ Starting Java backend on http://localhost:8080..."
java -cp out com.blabla.horserace.HorseRaceServer &
BACKEND_PID=$!

for i in {1..20}; do
  curl -sf http://localhost:8080/api/race/status > /dev/null 2>&1 && break
  sleep 0.5
done
echo "  Backend ready (PID: $BACKEND_PID)"

# 2. Install (if needed) & run React frontend
echo "▶ Starting React frontend on http://localhost:5173..."
cd "$ROOT/frontend"
if [ ! -d "node_modules" ]; then
  npm install --silent
fi
npm run dev &
FRONT_PID=$!

echo ""
echo "  Open in browser: http://localhost:5173"
echo "  Java API:        http://localhost:8080"
echo "  Press Ctrl+C to stop both servers."
echo ""

trap "kill $BACKEND_PID $FRONT_PID 2>/dev/null; echo 'Stopped.'" EXIT
wait
