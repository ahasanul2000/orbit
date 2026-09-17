import { createFileRoute } from "@tanstack/react-router";
import { inboxEvents } from "@/lib/inbox-events.server";

export const Route = createFileRoute("/api/public/inbox/stream")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const workspaceId = url.searchParams.get("workspaceId");
        if (!workspaceId) {
          return new Response("Missing workspaceId", { status: 400 });
        }

        const encoder = new TextEncoder();
        const channel = `inbox:${workspaceId}`;

        const stream = new ReadableStream({
          start(controller) {
            // Initial connection event
            controller.enqueue(encoder.encode(`event: connected\ndata: "connected"\n\n`));

            const onEvent = (payload: any) => {
              try {
                controller.enqueue(encoder.encode(`event: message\ndata: ${JSON.stringify(payload)}\n\n`));
              } catch {
                // Stream closed
              }
            };

            inboxEvents.on(channel, onEvent);

            // 15s keepalive ping
            const heartbeat = setInterval(() => {
              try {
                controller.enqueue(encoder.encode(`: ping\n\n`));
              } catch {
                clearInterval(heartbeat);
              }
            }, 15_000);

            request.signal.addEventListener("abort", () => {
              clearInterval(heartbeat);
              inboxEvents.off(channel, onEvent);
            });
          },
        });

        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
          },
        });
      },
    },
  },
});
