#!/usr/bin/env python3
import sys
import os
import secrets
import base64
import json
import time
import hmac
import hashlib

def base64url(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode("utf-8").rstrip("=")

def sign_jwt(payload: dict, secret: str) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    header_enc = base64url(json.dumps(header, separators=(',', ':')).encode())
    payload_enc = base64url(json.dumps(payload, separators=(',', ':')).encode())
    message = f"{header_enc}.{payload_enc}".encode()
    sig = hmac.new(secret.encode(), message, hashlib.sha256).digest()
    sig_enc = base64url(sig)
    return f"{header_enc}.{payload_enc}.{sig_enc}"

vps_host = sys.argv[1] if len(sys.argv) > 1 else "YOUR_VPS_IP"
jwt_secret = secrets.token_hex(32)
db_password = secrets.token_hex(16)

now = int(time.time())
exp = now + 60 * 60 * 24 * 365 * 10 # 10 years

anon_key = sign_jwt({"role": "anon", "iss": "supabase", "iat": now, "exp": exp}, jwt_secret)
service_role_key = sign_jwt({"role": "service_role", "iss": "supabase", "iat": now, "exp": exp}, jwt_secret)

script_dir = os.path.dirname(os.path.abspath(__file__))
env_file = os.path.join(script_dir, ".env")

with open(env_file, "w", encoding="utf-8") as f:
    f.write(f"""# Supabase VPS Environment
POSTGRES_PASSWORD={db_password}
JWT_SECRET={jwt_secret}
ANON_KEY={anon_key}
SERVICE_ROLE_KEY={service_role_key}
API_EXTERNAL_URL=http://{vps_host}:8000
SITE_URL=http://{vps_host}:8000
""")

print("=================================================================")
print("[SUCCESS] Keys & .env generated successfully!")
print("=================================================================")
print(f"VPS Host / IP: {vps_host}")
print(f"Database Password: {db_password}")
print(f"JWT Secret: {jwt_secret}")
print("")
print("Add these to your Orbit web app (.env):")
print("-----------------------------------------------------------------")
print(f"VITE_SUPABASE_URL=http://{vps_host}:8000")
print(f"SUPABASE_URL=http://{vps_host}:8000")
print(f"VITE_SUPABASE_PUBLISHABLE_KEY={anon_key}")
print(f"SUPABASE_PUBLISHABLE_KEY={anon_key}")
print(f"SUPABASE_SERVICE_ROLE_KEY={service_role_key}")
print("=================================================================")
