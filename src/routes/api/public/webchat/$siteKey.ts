import { createFileRoute } from "@tanstack/react-router";

import { handleWebChatGet, handleWebChatOptions, handleWebChatPost } from "@/lib/webchat/server";

export const Route = createFileRoute("/api/public/webchat/$siteKey")({
  server: {
    handlers: {
      GET: ({ request, params }) => handleWebChatGet(params.siteKey, request),
      POST: ({ request, params }) => handleWebChatPost(params.siteKey, request),
      OPTIONS: ({ request, params }) => handleWebChatOptions(params.siteKey, request),
    },
  },
});
