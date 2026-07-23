import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/webhooks/whatsapp")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { handleWebhookVerify } = await import("@/lib/meta-webhook.server");
        return handleWebhookVerify("whatsapp", request);
      },
      POST: async ({ request }) => {
        const { handleWebhookPost } = await import("@/lib/meta-webhook.server");
        return handleWebhookPost("whatsapp", request);
      },
    },
  },
});
