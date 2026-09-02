import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";

try {
  process.loadEnvFile?.();
} catch (error) {
  const code = error instanceof Error && "code" in error ? error.code : null;
  if (code !== "ENOENT") console.error("[supabase] could not load runtime .env", error);
}

export const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  (import.meta as any).env?.VITE_SUPABASE_URL ||
  "https://dsgbiuciaefscjexrxen.supabase.co";

export const supabaseAnonKey =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  (import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_x_mRmvdGmjn96WLsMK44wQ_BIf1da5v";

export const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseServiceKey) {
  throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
}

// supabaseAdmin uses service role key — bypasses RLS for server-side queries
export const supabaseAdmin = createClient<Database>(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
export const createSupabaseServerClient = () =>
  createClient<Database>(supabaseUrl, supabaseAnonKey);
