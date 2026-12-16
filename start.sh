#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [ ! -d "$ROOT_DIR/backend/.venv" ] || [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "Running preflight setup check..."
  python3 "$ROOT_DIR/setup.py"
fi

echo "Starting Surround Wave Backend (http://127.0.0.1:8000)..."
cd "$ROOT_DIR/backend"
"$ROOT_DIR/backend/.venv/bin/uvicorn" app.main:app --host 127.0.0.1 --port 8000 &
BACK_PID=$!

echo "Starting Surround Wave Frontend (http://127.0.0.1:5173)..."
cd "$ROOT_DIR/frontend"
npm run dev &
FRONT_PID=$!

cleanup() {
  echo ""
  echo "Shutting down Surround Wave..."
  kill "$BACK_PID" "$FRONT_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

wait
