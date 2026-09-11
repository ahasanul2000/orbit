#!/usr/bin/env bash
set -e

echo "================================================================="
echo " Orbit AI — VPS Supabase Database Setup & Migration"
echo "================================================================="

VPS_HOST="${1:-}"
if [ -z "$VPS_HOST" ]; then
    # Auto-detect public IP if not provided
    VPS_HOST=$(curl -s ifconfig.me || curl -s icanhazip.com || echo "localhost")
fi

echo "[*] Detected VPS Host / IP: $VPS_HOST"

# 1. Check & install Docker if missing
if ! command -v docker &> /dev/null; then
    echo "[*] Docker not found. Installing Docker..."
    curl -fsSL https://get.docker.com | sh
    systemctl enable --now docker
fi

# 2. Check Docker compose
if ! docker compose version &> /dev/null; then
    echo "[*] Installing Docker Compose plugin..."
    apt-get update && apt-get install -y docker-compose-plugin || yum install -y docker-compose-plugin
fi

# 3. Generate keys and .env
echo "[*] Generating cryptographically secure keys & .env..."
if command -v python3 &> /dev/null; then
    python3 generate-keys.py "$VPS_HOST"
elif command -v node &> /dev/null; then
    node generate-keys.cjs "$VPS_HOST"
else
    echo "[!] Neither python3 nor node found. Please install python3 (apt install -y python3)."
    exit 1
fi

# 4. Start Docker containers
echo "[*] Starting Supabase containers with Docker Compose..."
docker compose pull
docker compose up -d

# 5. Wait for PostgreSQL to become healthy
echo "[*] Waiting for PostgreSQL to be ready..."
until docker compose exec -T db pg_isready -U postgres -d postgres > /dev/null 2>&1; do
    echo "    Waiting for db service..."
    sleep 3
done

# 6. Apply Schema
echo "[*] Applying Orbit database schema (102 tables, 108 RPC functions, RLS)..."
docker compose exec -T db psql -U postgres -d postgres -v ON_ERROR_STOP=0 -f /docker-entrypoint-initdb.d/init-schema.sql

echo "================================================================="
echo "[SUCCESS] Orbit VPS Database is UP and running!"
echo "================================================================="
echo "Supabase Studio (Web Dashboard): http://${VPS_HOST}:8000"
echo "Direct PostgreSQL Connection: postgresql://postgres:<password>@${VPS_HOST}:5432/postgres"
echo ""
echo "Please copy the generated environment variables from the box above"
echo "and paste them into your Orbit web application .env file."
echo "================================================================="
