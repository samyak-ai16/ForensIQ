#!/usr/bin/env sh
set -eu

if [ -z "${JWT_SECRET_KEY:-}" ]; then
  echo "WARNING: JWT_SECRET_KEY is not set; generating ephemeral runtime secret." >&2
  JWT_SECRET_KEY="$(python -c 'import secrets; print(secrets.token_hex(32))')"
  export JWT_SECRET_KEY
fi

alembic upgrade head

if [ "${SEED_ON_START:-true}" = "true" ]; then
  python -m app.db.seed
fi

exec "$@"
