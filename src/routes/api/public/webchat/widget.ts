import { createFileRoute } from "@tanstack/react-router";

import { WEBCHAT_WIDGET_SCRIPT } from "@/lib/webchat/widget-script";

export const Route = createFileRoute("/api/public/webchat/widget")({
  server: {
    handlers: {
      GET: () =>
        new Response(WEBCHAT_WIDGET_SCRIPT, {
          headers: {
            "content-type": "application/javascript; charset=utf-8",
            "cache-control": "public, max-age=300, stale-while-revalidate=86400",
            "x-content-type-options": "nosniff",
          },
        }),
    },
  },
});
