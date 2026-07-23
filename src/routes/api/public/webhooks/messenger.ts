import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/webhooks/messenger")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleWebhookVerify } = await import("@/lib/meta-webhook.server");
        return handleWebhookVerify("messenger", request);
      },
      POST: async ({ request }) => {
        const { handleWebhookPost } = await import("@/lib/meta-webhook.server");
        return handleWebhookPost("messenger", request);
      },
    },
  },
});
