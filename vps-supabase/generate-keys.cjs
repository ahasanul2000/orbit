#!/usr/bin/env node
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

function signJwt(payload, secret) {
  const header = { alg: "HS256", typ: "JWT" };
  const encodedHeader = base64url(JSON.stringify(header));
  const encodedPayload = base64url(JSON.stringify(payload));
  const signature = crypto
    .createHmac("sha256", secret)
    .update(encodedHeader + "." + encodedPayload)
    .digest("base64url");
  return encodedHeader + "." + encodedPayload + "." + signature;
}

const vpsHost = process.argv[2] || "YOUR_VPS_IP";
const jwtSecret = crypto.randomBytes(32).toString("hex");
const dbPassword = crypto.randomBytes(16).toString("hex");

const now = Math.floor(Date.now() / 1000);
const exp = now + 60 * 60 * 24 * 365 * 10; // 10 years

const anonKey = signJwt({ role: "anon", iss: "supabase", iat: now, exp }, jwtSecret);
const serviceRoleKey = signJwt({ role: "service_role", iss: "supabase", iat: now, exp }, jwtSecret);

const envContent = `# Supabase VPS Environment
POSTGRES_PASSWORD=${dbPassword}
JWT_SECRET=${jwtSecret}
ANON_KEY=${anonKey}
SERVICE_ROLE_KEY=${serviceRoleKey}
API_EXTERNAL_URL=http://${vpsHost}:8000
SITE_URL=http://${vpsHost}:8000
`;

const envPath = path.join(__dirname, ".env");
fs.writeFileSync(envPath, envContent, "utf-8");

console.log("=================================================================");
console.log("🎉 Keys & .env generated successfully!");
console.log("=================================================================");
console.log(`VPS Host / IP: ${vpsHost}`);
console.log(`Database Password: ${dbPassword}`);
console.log(`JWT Secret: ${jwtSecret}`);
console.log("");
console.log("👉 Add these to your Orbit web app (.env):");
console.log("-----------------------------------------------------------------");
console.log(`VITE_SUPABASE_URL=http://${vpsHost}:8000`);
console.log(`SUPABASE_URL=http://${vpsHost}:8000`);
console.log(`VITE_SUPABASE_PUBLISHABLE_KEY=${anonKey}`);
console.log(`SUPABASE_PUBLISHABLE_KEY=${anonKey}`);
console.log(`SUPABASE_SERVICE_ROLE_KEY=${serviceRoleKey}`);
console.log("=================================================================");
