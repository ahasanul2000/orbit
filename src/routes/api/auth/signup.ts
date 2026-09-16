import { createFileRoute } from '@tanstack/react-router';
import { signUpUser } from '@/lib/auth.server';

export const Route = createFileRoute('/api/auth/signup')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json();
          const { email, password, fullName, autoConfirm } = body || {};

          const result = await signUpUser({
            email,
            password,
            fullName,
            autoConfirm: Boolean(autoConfirm),
          });

          if (result.error) {
            return new Response(JSON.stringify({ error: result.error.message }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          return new Response(JSON.stringify(result.data), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Server error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      },
    },
  },
});
