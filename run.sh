#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

if [ ! -d .venv ]; then
  python3 -m venv .venv
fi

# Bootstrap pip inside the venv if it was created without pip.
if ! .venv/bin/python -m pip --version >/dev/null 2>&1; then
  .venv/bin/python -m ensurepip --upgrade >/dev/null 2>&1 || true
fi

.venv/bin/python -m pip install -q -r requirements.txt

export DARSLY_SECRET_KEY="${DARSLY_SECRET_KEY:-dev-darsly-secret-change-me}"
export PORT="${PORT:-5000}"

echo "DARSLY starting at http://127.0.0.1:${PORT}"
exec .venv/bin/python -m backend.app
