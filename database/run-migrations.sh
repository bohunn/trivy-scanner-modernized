#!/bin/bash
# Run all SQL migrations in order
set -e

MIGRATIONS_DIR="/docker-entrypoint-initdb.d/migrations"

echo "Running migrations from $MIGRATIONS_DIR..."

for f in $(ls -1 "$MIGRATIONS_DIR"/*.sql 2>/dev/null | sort); do
    echo "Applying migration: $f"
    psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "$f"
done

echo "All migrations completed successfully"
