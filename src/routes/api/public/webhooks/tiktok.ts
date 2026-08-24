import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/webhooks/tiktok")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleTikTokWebhookVerify } = await import("@/lib/tiktok-webhook.server");
        return handleTikTokWebhookVerify(request);
      },
      POST: async ({ request }) => {
        const { handleTikTokWebhookPost } = await import("@/lib/tiktok-webhook.server");
        return handleTikTokWebhookPost(request);
      },
    },
  },
});
