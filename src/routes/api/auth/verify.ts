import { createFileRoute } from '@tanstack/react-router';
import { verifyEmailToken } from '@/lib/auth.server';

export const Route = createFileRoute('/api/auth/verify')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const url = new URL(request.url);
          const token = url.searchParams.get('token');

          if (!token) {
            return new Response('Missing verification token', { status: 400 });
          }

          const result = await verifyEmailToken(token);

          if (!result.success) {
            // Redirect to auth page with error
            return new Response(null, {
              status: 302,
              headers: {
                Location: `/auth?error=${encodeURIComponent(result.error || 'Verification failed')}`,
              },
            });
          }

          // Successfully verified! Redirect to auth with success notice
          return new Response(null, {
            status: 302,
            headers: {
              Location: `/auth?verified=true&email=${encodeURIComponent(result.email || '')}`,
            },
          });
        } catch (err: any) {
          return new Response(null, {
            status: 302,
            headers: {
              Location: `/auth?error=${encodeURIComponent(err?.message || 'Verification error')}`,
            },
          });
        }
      },
    },
  },
});
