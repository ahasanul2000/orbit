import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

try {
  process.loadEnvFile?.();
} catch (error) {
  const code = error instanceof Error && "code" in error ? error.code : null;
  if (code !== "ENOENT") console.error("[orbit] could not load runtime .env", error);
}

export const orbitUrl =
  process.env.ORBIT_API_URL ||
  process.env.VITE_ORBIT_API_URL ||
  (import.meta as any).env?.VITE_ORBIT_API_URL ||
  "https://orbitchatbot.com";

export const orbitAnonKey =
  process.env.ORBIT_ANON_KEY ||
  process.env.VITE_ORBIT_ANON_KEY ||
  (import.meta as any).env?.VITE_ORBIT_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzg5MDA3ODE2LCJleHAiOjIxMDQzNjc4MTZ9.qhJsKeSZk0xp6-4kqLOjOO2zDECqfXq-swg8UZmlzno";

export const orbitServiceKey =
  process.env.ORBIT_SERVICE_ROLE_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIiwiaXNzIjoic3VwYWJhc2UiLCJpYXQiOjE3ODkwMDc4MTYsImV4cCI6MjEwNDM2NzgxNn0.EVpb-Q1L-7T617DdqLFDFg1V1OfhbES24GYC-JHhKpM";

// orbitAdmin uses service role key — bypasses RLS for server-side queries
export const orbitAdmin = createClient<Database>(orbitUrl, orbitServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export const createOrbitServerClient = () =>
  createClient<Database>(orbitUrl, orbitAnonKey);

// Aliases for backwards compatibility with any remaining code
export const supabaseUrl = orbitUrl;
export const supabaseAnonKey = orbitAnonKey;
export const supabaseServiceKey = orbitServiceKey;
export const supabaseAdmin = orbitAdmin;
export const createSupabaseServerClient = createOrbitServerClient;
