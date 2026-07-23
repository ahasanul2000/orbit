import { createFileRoute } from "@tanstack/react-router";
import { signUnsub } from "@/lib/email-dispatch.server";

/**
 * One-click unsubscribe (RFC 8058 compatible).
 * GET → renders a small confirmation page and records the suppression.
 * POST → for List-Unsubscribe-Post=One-Click; records and returns 200.
 */
async function suppress(workspaceId: string, email: string, source: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin
    .from("email_suppressions")
    .upsert(
      { workspace_id: workspaceId, email: email.toLowerCase(), reason: "unsubscribed", source } as never,
      { onConflict: "workspace_id,email" },
    );
}

export const Route = createFileRoute("/api/public/unsubscribe/$workspaceId/$email/$sig")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { workspaceId, email, sig } = params;
        const decoded = decodeURIComponent(email);
        if (signUnsub(workspaceId, decoded) !== sig) {
          return new Response("Invalid unsubscribe link", { status: 401 });
        }
        await suppress(workspaceId, decoded, "one-click-web");
        return new Response(
          `<!doctype html><html><head><meta charset="utf-8"><title>Unsubscribed</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui,sans-serif;max-width:480px;margin:80px auto;padding:24px;text-align:center;color:#111}h1{font-size:22px;margin:0 0 8px}p{color:#555;line-height:1.5}</style></head><body><h1>You're unsubscribed</h1><p>${decoded.replace(/</g, "&lt;")} has been removed from this workspace's mailing list. You won't receive further marketing emails from this sender.</p></body></html>`,
          { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
        );
      },
      POST: async ({ params }) => {
        const { workspaceId, email, sig } = params;
        const decoded = decodeURIComponent(email);
        if (signUnsub(workspaceId, decoded) !== sig) return new Response("Invalid", { status: 401 });
        await suppress(workspaceId, decoded, "one-click-post");
        return new Response("ok", { status: 200 });
      },
    },
  },
});
