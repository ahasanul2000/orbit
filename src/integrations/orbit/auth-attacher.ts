import { createMiddleware } from '@tanstack/react-start';
import { orbit } from './client';

export const attachOrbitAuth = createMiddleware({ type: 'function' }).client(
  async ({ next }) => {
    const { data } = await orbit.auth.getSession();
    const token = data.session?.access_token;
    return next({
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  },
);

export const attachSupabaseAuth = attachOrbitAuth;
