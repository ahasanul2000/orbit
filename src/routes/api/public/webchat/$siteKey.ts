import { createFileRoute } from "@tanstack/react-router";

import { handleWebChatGet, handleWebChatOptions, handleWebChatPost } from "@/lib/webchat/server";

export const Route = createFileRoute("/api/public/webchat/$siteKey")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        return handleWebChatGet(params.siteKey, request);
      },
      POST: async ({ request, params }) => {
        return handleWebChatPost(params.siteKey, request);
      },
      OPTIONS: async ({ request, params }) => {
        return handleWebChatOptions(params.siteKey, request);
      },
    },
  },
});
