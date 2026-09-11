#!/usr/bin/env bash
set -e

echo "[*] Importing schema.sql into VPS Postgres container..."
docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=0 -f /docker-entrypoint-initdb.d/init-schema.sql
echo "[SUCCESS] Schema imported successfully!"
