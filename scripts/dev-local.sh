#!/usr/bin/env bash
# Run PodBrew locally against a throwaway Postgres database.
#
#   bash scripts/dev-local.sh            # set up (if needed) and start the dev server
#   bash scripts/dev-local.sh --setup    # set up only: deps, database, schema
#
# Real API keys are optional. Any key you export before running this is used;
# anything unset gets a placeholder so the UI loads (AI generation, sign-in
# and payments will not work without real keys).
set -euo pipefail
cd "$(dirname "$0")/.."

PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
PGDATA="${PGDATA:-/var/tmp/podbrew-pgdata}"
PGPORT="${PGPORT:-5432}"
DB_NAME="${DB_NAME:-podbrew}"

if [ ! -d node_modules ]; then
  echo "[dev-local] Installing dependencies..."
  npm ci --no-audit --no-fund
fi

if [ -z "${DATABASE_URL:-}" ]; then
  if [ -z "$PGBIN" ]; then
    echo "[dev-local] Postgres not found. Install it or set DATABASE_URL." >&2
    exit 1
  fi
  run_pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
  if [ ! -f "$PGDATA/PG_VERSION" ]; then
    echo "[dev-local] Creating local database cluster in $PGDATA..."
    mkdir -p "$PGDATA"
    [ "$(id -u)" = 0 ] && chown postgres "$PGDATA"
    run_pg "$PGBIN/initdb -D $PGDATA -A trust" >/dev/null
  fi
  if ! "$PGBIN/pg_isready" -h localhost -p "$PGPORT" >/dev/null 2>&1; then
    echo "[dev-local] Starting Postgres..."
    run_pg "$PGBIN/pg_ctl -D $PGDATA -l $PGDATA/server.log -o '-p $PGPORT -k /var/tmp' -w start" >/dev/null
  fi
  psql -h localhost -p "$PGPORT" -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1 \
    || psql -h localhost -p "$PGPORT" -U postgres -qc "CREATE DATABASE $DB_NAME"
  export DATABASE_URL="postgresql://postgres@localhost:$PGPORT/$DB_NAME"
fi

echo "[dev-local] Syncing database schema..."
# Output stays visible: drizzle-kit can stop and ask a question (for example
# before adding a unique constraint). Answer "No ... without truncating".
npx drizzle-kit push --force

[ "${1:-}" = "--setup" ] && { echo "[dev-local] Setup complete."; exit 0; }

# Placeholders only for keys you have not set yourself.
for key in OPENAI_API_KEY PERPLEXITY_API_KEY XAI_API_KEY GOOGLE_CLOUD_API_KEY \
           GOOGLE_API_KEY GOOGLE_GENAI_API_KEY GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET \
           AI_INTEGRATIONS_OPENROUTER_API_KEY AI_INTEGRATIONS_GEMINI_API_KEY; do
  [ -n "${!key:-}" ] || export "$key=placeholder-for-local-dev"
done
[ -n "${STRIPE_SECRET_KEY:-}" ] || export STRIPE_SECRET_KEY=sk_test_placeholder
[ -n "${SESSION_SECRET:-}" ] || export SESSION_SECRET="local-dev-$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')"
export PORT="${PORT:-5000}"

echo "[dev-local] Starting PodBrew on http://localhost:$PORT"
exec npm run dev
