import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Bounce/complaint/unsubscribe webhook receiver.
 *   /api/public/webhooks/email/:provider
 * Supports: sendgrid, resend, postmark, mailgun, ses (via SNS), brevo.
 *
 * Each provider event that indicates permanent failure or opt-out is
 * added to email_suppressions. The webhook must include a workspaceId
 * query param so we know which workspace to attribute the suppression to.
 */

type ParsedEvent = {
  email: string;
  reason: "bounce" | "complaint" | "unsubscribed" | "spam";
  meta?: Record<string, unknown>;
};

async function suppressMany(workspaceId: string, events: ParsedEvent[]) {
  if (!events.length) return 0;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const rows = events.map((e) => ({
    workspace_id: workspaceId,
    email: e.email.toLowerCase(),
    reason: e.reason,
    source: "provider-webhook",
    metadata: (e.meta ?? {}) as never,
  }));
  const { error } = await supabaseAdmin
    .from("email_suppressions")
    .upsert(rows as never, { onConflict: "workspace_id,email" });
  if (error) console.error("suppress upsert", error.message);
  return rows.length;
}

function parseResend(body: unknown): ParsedEvent[] {
  const b = body as { type?: string; data?: { email?: string; to?: string | string[] } };
  const t = b?.type ?? "";
  const to = Array.isArray(b?.data?.to) ? b!.data!.to[0] : (b?.data?.to ?? b?.data?.email);
  if (!to) return [];
  if (t === "email.bounced") return [{ email: to, reason: "bounce" }];
  if (t === "email.complained") return [{ email: to, reason: "complaint" }];
  return [];
}

function parseSendgrid(body: unknown): ParsedEvent[] {
  const arr = Array.isArray(body) ? body : [];
  const out: ParsedEvent[] = [];
  for (const ev of arr as Array<{ event?: string; email?: string; reason?: string }>) {
    if (!ev.email) continue;
    if (ev.event === "bounce" || ev.event === "dropped") out.push({ email: ev.email, reason: "bounce", meta: { reason: ev.reason } });
    else if (ev.event === "spamreport") out.push({ email: ev.email, reason: "complaint" });
    else if (ev.event === "unsubscribe" || ev.event === "group_unsubscribe") out.push({ email: ev.email, reason: "unsubscribed" });
  }
  return out;
}

function parsePostmark(body: unknown): ParsedEvent[] {
  const b = body as { RecordType?: string; Email?: string; Recipient?: string; Type?: string };
  const email = b?.Email ?? b?.Recipient;
  if (!email) return [];
  if (b?.RecordType === "Bounce") return [{ email, reason: "bounce", meta: { type: b.Type } }];
  if (b?.RecordType === "SpamComplaint") return [{ email, reason: "complaint" }];
  if (b?.RecordType === "SubscriptionChange") return [{ email, reason: "unsubscribed" }];
  return [];
}

function parseMailgun(body: unknown): ParsedEvent[] {
  const b = body as { "event-data"?: { event?: string; recipient?: string; severity?: string } };
  const ev = b?.["event-data"];
  if (!ev?.recipient) return [];
  if (ev.event === "failed" && ev.severity === "permanent") return [{ email: ev.recipient, reason: "bounce" }];
  if (ev.event === "complained") return [{ email: ev.recipient, reason: "complaint" }];
  if (ev.event === "unsubscribed") return [{ email: ev.recipient, reason: "unsubscribed" }];
  return [];
}

function parseBrevo(body: unknown): ParsedEvent[] {
  const b = body as { event?: string; email?: string };
  if (!b?.email) return [];
  if (b.event === "hard_bounce") return [{ email: b.email, reason: "bounce" }];
  if (b.event === "spam") return [{ email: b.email, reason: "complaint" }];
  if (b.event === "unsubscribed") return [{ email: b.email, reason: "unsubscribed" }];
  return [];
}

function parseSes(body: unknown): ParsedEvent[] {
  // Amazon SNS notification. Payload has "Message" (stringified JSON).
  const raw = (body as { Message?: string })?.Message;
  const msg = raw ? (JSON.parse(raw) as { notificationType?: string; bounce?: { bouncedRecipients?: Array<{ emailAddress: string }> }; complaint?: { complainedRecipients?: Array<{ emailAddress: string }> } }) : (body as any);
  const t = msg?.notificationType;
  if (t === "Bounce") return (msg.bounce?.bouncedRecipients ?? []).map((r: { emailAddress: string }) => ({ email: r.emailAddress, reason: "bounce" as const }));
  if (t === "Complaint") return (msg.complaint?.complainedRecipients ?? []).map((r: { emailAddress: string }) => ({ email: r.emailAddress, reason: "complaint" as const }));
  return [];
}

async function verifyProviderSignature(provider: string, request: Request, raw: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("platform_settings").select("value").eq("key", `email_${provider}_webhook_secret`).maybeSingle();
  const secret = (data?.value as { value?: string } | null)?.value;
  if (!secret) return true; // no secret configured → skip verification (dev)
  const sig = request.headers.get("x-signature") ?? request.headers.get("x-webhook-signature") ?? request.headers.get("x-hub-signature-256") ?? "";
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(sig.replace(/^sha256=/, ""));
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const Route = createFileRoute("/api/public/webhooks/email/$provider")({
  server: {
    handlers: {
      POST: async ({ params, request }) => {
        const url = new URL(request.url);
        const workspaceId = url.searchParams.get("workspaceId");
        if (!workspaceId) return new Response("Missing workspaceId", { status: 400 });

        const raw = await request.text();
        if (!(await verifyProviderSignature(params.provider, request, raw))) {
          return new Response("Invalid signature", { status: 401 });
        }
        let body: unknown; try { body = JSON.parse(raw); } catch { body = {}; }

        let events: ParsedEvent[] = [];
        switch (params.provider) {
          case "resend": events = parseResend(body); break;
          case "sendgrid": events = parseSendgrid(body); break;
          case "postmark": events = parsePostmark(body); break;
          case "mailgun": events = parseMailgun(body); break;
          case "brevo": events = parseBrevo(body); break;
          case "ses": events = parseSes(body); break;
          default: return new Response("Unknown provider", { status: 400 });
        }
        const n = await suppressMany(workspaceId, events);
        return new Response(JSON.stringify({ ok: true, suppressed: n, received: events.length }), {
          headers: { "content-type": "application/json" },
        });
      },
      GET: async ({ params }) => new Response(JSON.stringify({ ok: true, provider: params.provider }), { headers: { "content-type": "application/json" } }),
    },
  },
});
