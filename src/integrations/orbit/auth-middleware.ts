import { createMiddleware } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { orbitAdmin, orbitUrl, orbitAnonKey } from './client.server';
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';

export const requireOrbitAuth = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const request = getRequest();
  const authHeader = request?.headers?.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) throw new Error('Unauthorized: Bearer token required');
  
  const token = authHeader.slice(7);
  const { data, error } = await orbitAdmin.auth.getUser(token);
  if (error || !data?.user) throw new Error('Unauthorized: Invalid token');

  const userClient = createClient<Database>(orbitUrl, orbitAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });

  return next({
    context: {
      orbit: userClient,
      supabase: userClient,
      userId: data.user.id,
      claims: { sub: data.user.id, email: data.user.email }
    }
  });
});

export const requireSupabaseAuth = requireOrbitAuth;
