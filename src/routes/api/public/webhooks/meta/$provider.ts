import { createFileRoute } from "@tanstack/react-router";
import { handleWebhookPost, handleWebhookVerify } from "@/lib/meta-webhook.server";
import type { Provider } from "@/lib/meta.server";

export const Route = createFileRoute("/api/public/webhooks/meta/$provider")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        let provider = params.provider as Provider;
        if ((provider as string) === "facebook") provider = "messenger";
        if (!["whatsapp", "messenger", "instagram"].includes(provider)) {
          return new Response("unsupported provider", { status: 400 });
        }
        return handleWebhookVerify(provider, request);
      },
      POST: async ({ request, params }) => {
        let provider = params.provider as Provider;
        if ((provider as string) === "facebook") provider = "messenger";
        if (!["whatsapp", "messenger", "instagram"].includes(provider)) {
          return new Response("unsupported provider", { status: 400 });
        }
        return handleWebhookPost(provider, request);
      },
    },
  },
});
