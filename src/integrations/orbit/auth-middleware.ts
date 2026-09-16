import { createMiddleware } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { orbitAdmin } from './client.server';
import { getUserFromSessionToken } from '@/lib/auth.server';

export const requireOrbitAuth = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const request = getRequest();
  const authHeader = request?.headers?.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) throw new Error('Unauthorized: Bearer token required');

  const token = authHeader.slice(7);
  const user = await getUserFromSessionToken(token);
  if (!user) throw new Error('Unauthorized: Invalid token');

  return next({
    context: {
      orbit: orbitAdmin,
      supabase: orbitAdmin,
      userId: user.id,
      claims: { sub: user.id, email: user.email },
    },
  });
});

export const requireSupabaseAuth = requireOrbitAuth;
