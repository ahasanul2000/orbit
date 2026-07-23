import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createHmac } from "node:crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const wsInput = z.object({ workspaceId: z.string().uuid() });

/** Cryptographically strong URL-safe slug/secret. */
function randomToken(bytes = 24) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Buffer.from(arr)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export const listWebhooks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ workspaceId: z.string().uuid(), automationId: z.string().uuid().optional() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("automation_webhooks")
      .select("*, automations(name)")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (data.automationId) q = q.eq("automation_id", data.automationId);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const createWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        automationId: z.string().uuid(),
        label: z.string().max(120).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("automation_webhooks")
      .insert({
        workspace_id: data.workspaceId,
        automation_id: data.automationId,
        slug: randomToken(9),
        secret: randomToken(32),
        label: data.label ?? "Webhook trigger",
        created_by: context.userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const rotateWebhookSecret = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("automation_webhooks")
      .update({ secret: randomToken(32) })
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const toggleWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({ id: z.string().uuid(), workspaceId: z.string().uuid(), is_active: z.boolean() })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("automation_webhooks")
      .update({ is_active: data.is_active })
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z.object({ id: z.string().uuid(), workspaceId: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("automation_webhooks")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listDeliveries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        automationId: z.string().uuid().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    let q = context.supabase
      .from("webhook_deliveries")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false })
      .limit(data.limit ?? 50);
    if (data.automationId) q = q.eq("automation_id", data.automationId);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

/** Fire an outbound signed webhook (for testing action nodes). */
export const sendOutboundWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        automationId: z.string().uuid().optional(),
        url: z.string().url().max(2048),
        secret: z.string().min(8).max(256).optional(),
        payload: z.record(z.string(), z.unknown()).optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const body = JSON.stringify({
      event: "orbit.automation.test",
      automation_id: data.automationId ?? null,
      workspace_id: data.workspaceId,
      sent_at: new Date().toISOString(),
      data: data.payload ?? { hello: "world" },
    });
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const headers: Record<string, string> = {
      "content-type": "application/json",
      "user-agent": "OrbitAI-Webhooks/1.0",
      "x-orbit-timestamp": timestamp,
    };
    if (data.secret) {
      const sig = createHmac("sha256", data.secret).update(`${timestamp}.${body}`).digest("hex");
      headers["x-orbit-signature"] = `sha256=${sig}`;
    }

    const started = Date.now();
    let status = "success";
    let statusCode: number | null = null;
    let responsePreview: string | null = null;
    let errorMsg: string | null = null;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch(data.url, { method: "POST", headers, body, signal: controller.signal });
      clearTimeout(timer);
      statusCode = res.status;
      const text = await res.text();
      responsePreview = text.slice(0, 2000);
      if (!res.ok) {
        status = "failed";
        errorMsg = `HTTP ${res.status}`;
      }
    } catch (e) {
      status = "failed";
      errorMsg = (e as Error).message.slice(0, 500);
    }
    const duration = Date.now() - started;

    const { data: row, error } = await context.supabase
      .from("webhook_deliveries")
      .insert({
        workspace_id: data.workspaceId,
        automation_id: data.automationId ?? null,
        direction: "outbound",
        target_url: data.url,
        status,
        status_code: statusCode,
        duration_ms: duration,
        request_preview: body.slice(0, 2000),
        response_preview: responsePreview,
        error: errorMsg,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row;
  });
