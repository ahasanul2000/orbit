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

const supabaseUrl = (import.meta as any).env?.VITE_SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
const supabaseAnonKey = (import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || '';

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);

