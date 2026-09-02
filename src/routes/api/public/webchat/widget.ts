import { createFileRoute } from "@tanstack/react-router";

import { WEBCHAT_WIDGET_SCRIPT } from "@/lib/webchat/widget-script";
import { WEBCHAT_WIDGET_VERSION } from "@/lib/webchat/version";

export const Route = createFileRoute("/api/public/webchat/widget")({
  server: {
    handlers: {
      GET: async () => {
        return new Response(WEBCHAT_WIDGET_SCRIPT, {
          headers: {
            "content-type": "application/javascript; charset=utf-8",
            "cache-control": "no-cache, max-age=0, must-revalidate",
            "x-orbit-widget-version": WEBCHAT_WIDGET_VERSION,
            "x-content-type-options": "nosniff",
          },
        });
      },
    },
  },
});
