import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

// Polyfill globalThis.WebSocket for Node.js < 22 environments (e.g., Node 18/20 on cPanel)
if (typeof window === 'undefined' && typeof (globalThis as any).WebSocket === 'undefined') {
  class ServerWebSocketPolyfill {
    constructor() {}
    addEventListener() {}
    removeEventListener() {}
    send() {}
    close() {}
  }
  (globalThis as any).WebSocket = ServerWebSocketPolyfill;
}

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || (import.meta as any).env?.VITE_SUPABASE_URL || '';
const supabaseAnonKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || (import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || (import.meta as any).env?.VITE_SUPABASE_SERVICE_ROLE_KEY || supabaseAnonKey;


// supabaseAdmin uses service role key — bypasses RLS for server-side queries
export const supabaseAdmin = createClient<Database>(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});
export const createSupabaseServerClient = () => createClient<Database>(supabaseUrl, supabaseAnonKey);

