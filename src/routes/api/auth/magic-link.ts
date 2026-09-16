import { createFileRoute } from '@tanstack/react-router';
import { requestMagicLink } from '@/lib/auth.server';

export const Route = createFileRoute('/api/auth/magic-link')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = await request.json().catch(() => ({}));
          const { email } = body || {};

          if (!email) {
            return new Response(JSON.stringify({ error: 'Email is required' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const result = await requestMagicLink(email);

          if (!result.success) {
            return new Response(JSON.stringify({ error: result.error || 'Failed to send magic link' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          return new Response(JSON.stringify({ ok: true, message: 'Magic link sent successfully' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (err: any) {
          console.error('[api/auth/magic-link] Error:', err);
          return new Response(JSON.stringify({ error: err?.message || 'Server error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      },
    },
  },
});
