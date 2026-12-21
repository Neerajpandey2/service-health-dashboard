#!/usr/bin/env bash
# One-command local run for macOS / Linux (Windows: use .\run.ps1).
# Creates the backend venv, installs dependencies, starts API + web, Ctrl+C stops both.
set -euo pipefail

API_PORT="${API_PORT:-8000}"
WEB_PORT="${WEB_PORT:-5173}"
ROOT="$(cd "$(dirname "$0")" && pwd)"

PY=""
for c in python3 python; do
  if command -v "$c" >/dev/null 2>&1 && "$c" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' 2>/dev/null; then
    PY="$c"; break
  fi
done
[ -n "$PY" ] || { echo "Python 3.10+ is required: https://www.python.org/downloads/"; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "Node.js 20.19+ is required: https://nodejs.org/"; exit 1; }
echo "==> Python: $($PY --version)   Node: $(node --version)"

cd "$ROOT/backend"
[ -d .venv ] || { echo "==> Creating backend virtual environment"; "$PY" -m venv .venv; }
if [ -x .venv/bin/python ]; then VPY=.venv/bin/python; else VPY=.venv/Scripts/python; fi
echo "==> Installing backend requirements"
"$VPY" -m pip install --disable-pip-version-check -q -r requirements.txt

cd "$ROOT/frontend"
[ -d node_modules ] || { echo "==> Installing frontend dependencies (first run only)"; npm install --no-fund --no-audit; }

export PULSEOPS_ALLOWED_ORIGINS="http://localhost:$WEB_PORT,http://127.0.0.1:$WEB_PORT"
export VITE_DEV_API_PROXY="http://127.0.0.1:$API_PORT"
export VITE_PORT="$WEB_PORT"

cleanup() { echo; echo "==> Stopping servers"; kill "$API_PID" "$WEB_PID" 2>/dev/null || true; wait 2>/dev/null || true; }
trap cleanup INT TERM EXIT

(cd "$ROOT/backend" && exec "$VPY" -m uvicorn app.main:app --host 127.0.0.1 --port "$API_PORT") &
API_PID=$!
(cd "$ROOT/frontend" && exec npm run dev -- --host 127.0.0.1) &
WEB_PID=$!

sleep 3
echo
echo "  PulseOps is running"
echo "  Dashboard : http://127.0.0.1:$WEB_PORT"
echo "  API       : http://127.0.0.1:$API_PORT/api/health   (docs: /docs)"
echo "  Press Ctrl+C to stop both servers."
echo
wait -n "$API_PID" "$WEB_PID"
