import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

export const orbitApiUrl =
  (import.meta as any).env?.VITE_ORBIT_API_URL ||
  (typeof window !== 'undefined' ? window.location.origin : '') ||
  process.env.VITE_ORBIT_API_URL ||
  process.env.ORBIT_API_URL ||
  'https://orbitchatbot.com';

export const orbitAnonKey =
  (import.meta as any).env?.VITE_ORBIT_ANON_KEY ||
  process.env.VITE_ORBIT_ANON_KEY ||
  process.env.ORBIT_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzg5MDA3ODE2LCJleHAiOjIxMDQzNjc4MTZ9.qhJsKeSZk0xp6-4kqLOjOO2zDECqfXq-swg8UZmlzno';

export const orbit = createClient<Database>(orbitApiUrl, orbitAnonKey);
export const supabase = orbit;
