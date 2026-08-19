import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

export const supabaseUrl =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  (import.meta as any).env?.VITE_SUPABASE_URL ||
  'https://dsgbiuciaefscjexrxen.supabase.co';

export const supabaseAnonKey =
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  (import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_x_mRmvdGmjn96WLsMK44wQ_BIf1da5v';

export const supabaseServiceKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_SERVICE_ROLE_KEY ||
  (import.meta as any).env?.VITE_SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRzZ2JpdWNpYWVmc2NqZXhyeGVuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDA3ODAwMywiZXhwIjoyMDk5NjU0MDAzfQ.vcRbgsVbo-LY7X4U8dTcb3mbNqb2KiBMN5P_Zfcc48g';

// supabaseAdmin uses service role key — bypasses RLS for server-side queries
export const supabaseAdmin = createClient<Database>(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});
export const createSupabaseServerClient = () => createClient<Database>(supabaseUrl, supabaseAnonKey);


