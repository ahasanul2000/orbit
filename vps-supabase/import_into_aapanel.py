import subprocess
import os

psql_bin = "/www/server/pgsql/bin/psql"

# 1. Create standard roles if not exist
roles_sql = """
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticator') THEN
    CREATE ROLE authenticator NOINHERIT LOGIN PASSWORD 'OrbitSecurePassword2026!';
  END IF;
  GRANT anon TO authenticator;
  GRANT authenticated TO authenticator;
  GRANT service_role TO authenticator;
END
$$;
"""

print("[*] Creating roles in aaPanel PostgreSQL...")
subprocess.run([psql_bin, "-U", "postgres", "-d", "orbit", "-c", roles_sql], check=True)

# 2. Enable extensions
ext_sql = """
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
"""
print("[*] Enabling extensions...")
subprocess.run([psql_bin, "-U", "postgres", "-d", "orbit", "-c", ext_sql], check=True)

# 3. Import Orbit schema
schema_file = "/root/orbit-db/schema.sql"
print(f"[*] Importing schema from {schema_file} into aaPanel 'orbit' database...")
env = os.environ.copy()
res = subprocess.run([psql_bin, "-U", "postgres", "-d", "orbit", "-v", "ON_ERROR_STOP=0", "-f", schema_file], env=env)
print(f"[*] Import completed with exit code: {res.returncode}")

# 4. Count tables in aaPanel orbit database
count_sql = "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';"
res_count = subprocess.run([psql_bin, "-U", "postgres", "-d", "orbit", "-t", "-c", count_sql], capture_output=True, text=True, check=True)
print(f"[SUCCESS] Tables in aaPanel orbit database: {res_count.stdout.strip()}")
