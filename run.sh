#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-8000}"
export HOST PORT
export FLASK_DEBUG="${FLASK_DEBUG:-0}"
export DARSLY_SECRET_KEY="${DARSLY_SECRET_KEY:-dev-darsly-secret-change-me}"

# Default seeded admin (created on first DB init if missing)
export DARSLY_ADMIN_EMAIL="${DARSLY_ADMIN_EMAIL:-admin@darsly.local}"
export DARSLY_ADMIN_PASSWORD="${DARSLY_ADMIN_PASSWORD:-admin123}"
export DARSLY_ADMIN_NAME="${DARSLY_ADMIN_NAME:-Admin}"

PYTHON_BIN="${PYTHON_BIN:-python3}"
if [ -x "$ROOT/.venv/bin/python" ]; then
  PYTHON_BIN="$ROOT/.venv/bin/python"
fi

echo "DARSLY backend + static frontend"
echo "URL: http://${HOST}:${PORT}"
echo "Admin (seeded on first init): ${DARSLY_ADMIN_EMAIL} / ${DARSLY_ADMIN_PASSWORD}"
echo "Health: http://${HOST}:${PORT}/api/health"
exec "$PYTHON_BIN" -m backend.app
