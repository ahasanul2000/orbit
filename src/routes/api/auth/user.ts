import { createFileRoute } from '@tanstack/react-router';
import { getUserFromSessionToken } from '@/lib/auth.server';

export const Route = createFileRoute('/api/auth/user')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const authHeader = request.headers.get('authorization');
          if (!authHeader?.startsWith('Bearer ')) {
            return new Response(JSON.stringify({ user: null }), {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const token = authHeader.slice(7);
          const user = await getUserFromSessionToken(token);

          if (!user) {
            return new Response(JSON.stringify({ user: null }), {
              status: 401,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          return new Response(JSON.stringify({ user }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ user: null, error: err?.message }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      },
    },
  },
});
