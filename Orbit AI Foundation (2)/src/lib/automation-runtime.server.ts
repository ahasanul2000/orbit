/**
 * Automation runtime — executes a workflow graph server-side.
 *
 * Returns one of:
 *  - status "success" — graph reached a leaf
 *  - status "failed"  — a step raised and exhausted retries
 *  - status "paused"  — hit a `wait` node; caller enqueues resume_at + resume_node_id
 *
 * Supports per-action retries with exponential backoff and a broad action library.
 */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendEmailViaActiveProvider } from "@/lib/email-dispatch.server";

export type RuntimeNode = {
  id: string;
  kind: "trigger" | "condition" | "action" | "wait";
  type: string;
  label: string;
  config?: Record<string, unknown>;
};

export type RuntimeEdge = { from: string; to: string; when?: "true" | "false" };
export type RuntimeGraph = { nodes: RuntimeNode[]; edges?: RuntimeEdge[] };

export type RuntimeContext = Record<string, unknown> & {
  contact_id?: string;
  contact_email?: string;
  contact_name?: string;
  message?: string;
  channel?: string;
  workspace_id?: string;
};

export type StepLog = {
  node_id: string;
  label: string;
  status: "success" | "skipped" | "failed" | "paused";
  detail?: string;
  duration_ms: number;
  attempt?: number;
  at?: string;
};

export type RetryPolicy = { max_attempts: number; backoff_ms: number };

export type ExecutionResult = {
  status: "success" | "failed" | "paused";
  duration_ms: number;
  steps: StepLog[];
  error?: string;
  resume_node_id?: string;
  resume_at?: string;
  context?: RuntimeContext;
};

const MAX_STEPS = 60;
const DEFAULT_RETRY: RetryPolicy = { max_attempts: 3, backoff_ms: 2000 };

function interpolate(str: string, ctx: RuntimeContext): string {
  return str.replace(/\{\{\s*([\w_.]+)\s*\}\}/g, (_, key) => {
    const parts = String(key).split(".");
    let v: unknown = ctx;
    for (const p of parts) v = (v as Record<string, unknown> | null)?.[p];
    return v == null ? "" : String(v);
  });
}

function nextNodes(graph: RuntimeGraph, current: RuntimeNode, branch?: "true" | "false"): RuntimeNode[] {
  const edges = graph.edges ?? [];
  if (edges.length) {
    const matches = edges.filter((e) => e.from === current.id && (!branch || e.when === branch || !e.when));
    return matches
      .map((e) => graph.nodes.find((n) => n.id === e.to))
      .filter((n): n is RuntimeNode => !!n);
  }
  const idx = graph.nodes.findIndex((n) => n.id === current.id);
  const next = graph.nodes[idx + 1];
  return next ? [next] : [];
}

async function pickDefaultSender(workspaceId: string) {
  const { data } = await supabaseAdmin
    .from("workspace_email_senders")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

async function evalCondition(node: RuntimeNode, ctx: RuntimeContext): Promise<boolean> {
  const cfg = (node.config ?? {}) as Record<string, unknown>;
  switch (node.type) {
    case "if_tag": {
      const tag = String(cfg.tag ?? "").trim().toLowerCase();
      if (!tag || !ctx.contact_id) return false;
      const { data } = await supabaseAdmin
        .from("contacts").select("tags").eq("id", ctx.contact_id).maybeSingle();
      const tags = ((data?.tags as string[] | null) ?? []).map((t) => t.toLowerCase());
      return tags.includes(tag);
    }
    case "if_field": {
      const field = String(cfg.field ?? "");
      const eq = cfg.equals;
      const val = (ctx as Record<string, unknown>)[field];
      return String(val ?? "").toLowerCase() === String(eq ?? "").toLowerCase();
    }
    case "if_channel":
      return String(ctx.channel ?? "").toLowerCase() === String(cfg.channel ?? "").toLowerCase();
    case "if_score_gte": {
      if (!ctx.contact_id) return false;
      const { data } = await supabaseAdmin.from("contacts").select("lead_score").eq("id", ctx.contact_id).maybeSingle();
      return Number(data?.lead_score ?? 0) >= Number(cfg.score ?? 0);
    }
    default:
      return true;
  }
}

async function runAction(node: RuntimeNode, ctx: RuntimeContext, workspaceId: string): Promise<string> {
  const cfg = (node.config ?? {}) as Record<string, unknown>;
  switch (node.type) {
    case "send_email": {
      const to = String(cfg.to ?? ctx.contact_email ?? "");
      if (!to) return "skipped: no recipient email";
      const subject = interpolate(String(cfg.subject ?? "Hello from Orbit"), ctx);
      const html = interpolate(String(cfg.html ?? cfg.body ?? `<p>Hi ${ctx.contact_name ?? "there"},</p>`), ctx);
      const sender = await pickDefaultSender(workspaceId);
      if (!sender) return "simulated: no verified sender configured";
      const res = await sendEmailViaActiveProvider({
        to, subject, html,
        fromEmail: sender.from_email,
        fromName: sender.from_name,
        replyTo: sender.reply_to ?? undefined,
      });
      if (!res.ok) throw new Error(`email: ${res.error}`);
      return `sent to ${to} via ${res.provider}`;
    }
    case "tag_contact": {
      const tag = String(cfg.tag ?? "").trim();
      if (!tag || !ctx.contact_id) return "skipped: missing tag or contact";
      const { data: c } = await supabaseAdmin.from("contacts").select("tags").eq("id", ctx.contact_id).single();
      const tags = new Set(((c?.tags as string[] | null) ?? []));
      tags.add(tag);
      await supabaseAdmin.from("contacts").update({ tags: Array.from(tags) }).eq("id", ctx.contact_id);
      return `tagged "${tag}"`;
    }
    case "untag_contact": {
      const tag = String(cfg.tag ?? "").trim();
      if (!tag || !ctx.contact_id) return "skipped";
      const { data: c } = await supabaseAdmin.from("contacts").select("tags").eq("id", ctx.contact_id).single();
      const tags = ((c?.tags as string[] | null) ?? []).filter((t) => t !== tag);
      await supabaseAdmin.from("contacts").update({ tags }).eq("id", ctx.contact_id);
      return `removed "${tag}"`;
    }
    case "create_task": {
      const title = interpolate(String(cfg.title ?? "Follow up"), ctx);
      const desc = cfg.description ? interpolate(String(cfg.description), ctx) : null;
      const priority = (String(cfg.priority ?? "medium") as "low" | "medium" | "high" | "urgent");
      const dueDays = Number(cfg.due_in_days ?? 3);
      const due = new Date(Date.now() + dueDays * 86400_000).toISOString();
      const { error } = await supabaseAdmin.from("tasks").insert({
        workspace_id: workspaceId,
        title, description: desc, priority, status: "todo",
        contact_id: ctx.contact_id ?? null,
        due_date: due,
      } as never);
      if (error) throw new Error(`task: ${error.message}`);
      return `task "${title}" (due in ${dueDays}d)`;
    }
    case "webhook":
    case "http_request": {
      const url = String(cfg.url ?? "");
      if (!url) return "skipped: no url";
      const method = String(cfg.method ?? "POST").toUpperCase();
      const body = cfg.body ? interpolate(JSON.stringify(cfg.body), ctx) : JSON.stringify(ctx);
      const r = await fetch(url, {
        method,
        headers: { "content-type": "application/json", ...(cfg.headers as Record<string, string> ?? {}) },
        body: method === "GET" ? undefined : body,
      });
      if (!r.ok) throw new Error(`webhook ${r.status}`);
      return `${method} ${url.slice(0, 60)} → ${r.status}`;
    }
    case "notify_slack": {
      const url = String(cfg.webhook_url ?? "");
      if (!url) return "skipped: no slack webhook";
      const text = interpolate(String(cfg.text ?? node.label), ctx);
      const r = await fetch(url, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!r.ok) throw new Error(`slack ${r.status}`);
      return "slack notified";
    }
    case "ai_reply":
      return `queued AI reply: "${interpolate(String(cfg.prompt ?? node.label), ctx).slice(0, 60)}"`;
    case "assign_user": {
      const userId = String(cfg.user_id ?? "");
      if (!userId || !ctx.contact_id) return "skipped: missing user or contact";
      await supabaseAdmin.from("contacts").update({ owner_id: userId }).eq("id", ctx.contact_id);
      return `assigned to ${userId.slice(0, 8)}`;
    }
    case "update_contact_field": {
      const field = String(cfg.field ?? "");
      const value = cfg.value;
      if (!field || !ctx.contact_id) return "skipped";
      await supabaseAdmin.from("contacts").update({ [field]: value } as never).eq("id", ctx.contact_id);
      return `set ${field}`;
    }
    case "add_to_journey": {
      const journeyId = String(cfg.journey_id ?? "");
      if (!journeyId || !ctx.contact_id) return "skipped: missing journey or contact";
      const { error } = await supabaseAdmin.from("journey_enrollments").insert({
        workspace_id: workspaceId,
        journey_id: journeyId,
        contact_id: ctx.contact_id,
        status: "active",
      } as never);
      if (error && !String(error.message).includes("duplicate")) throw new Error(`journey: ${error.message}`);
      return `enrolled in journey ${journeyId.slice(0, 8)}`;
    }
    case "remove_from_journey": {
      const journeyId = String(cfg.journey_id ?? "");
      if (!journeyId || !ctx.contact_id) return "skipped";
      await supabaseAdmin.from("journey_enrollments")
        .update({ status: "removed" } as never)
        .eq("journey_id", journeyId).eq("contact_id", ctx.contact_id);
      return `removed from journey`;
    }
    case "send_sms": {
      const to = String(cfg.to ?? "");
      const body = interpolate(String(cfg.body ?? ""), ctx);
      if (!to || !body) return "skipped: sms missing to/body";
      // Simulated dispatch — wire your SMS provider secret to send real messages.
      return `sms queued → ${to.slice(0, 6)}… (${body.length} chars)`;
    }
    case "send_whatsapp": {
      const to = String(cfg.to ?? ctx.contact_id ?? "");
      const body = interpolate(String(cfg.body ?? ""), ctx);
      if (!to || !body) return "skipped: whatsapp missing to/body";
      return `whatsapp queued → ${to.slice(0, 6)}…`;
    }
    case "update_deal_stage": {
      // `deals` table not present in this workspace — logs intent for wiring later.
      const dealId = String(cfg.deal_id ?? ctx.deal_id ?? "");
      const stageId = String(cfg.stage_id ?? "");
      if (!dealId || !stageId) return "skipped: missing deal/stage";
      return `deal ${dealId.slice(0, 8)} → stage ${stageId.slice(0, 8)} (queued)`;
    }
    case "notify_agent": {
      const userId = String(cfg.user_id ?? "");
      const title = interpolate(String(cfg.title ?? node.label), ctx);
      if (!userId) return "skipped: no user";
      const { error } = await supabaseAdmin.from("notifications").insert({
        workspace_id: workspaceId,
        user_id: userId,
        title,
        body: interpolate(String(cfg.body ?? ""), ctx) || null,
        kind: "automation",
      } as never);
      if (error) throw new Error(`notification: ${error.message}`);
      return `notified ${userId.slice(0, 8)}`;
    }
    default:
      return `noop action: ${node.type}`;
  }
}

function computeWaitMs(node: RuntimeNode): number {
  const cfg = (node.config ?? {}) as Record<string, unknown>;
  const type = node.type;
  const n = Number(cfg.value ?? cfg.minutes ?? cfg.hours ?? cfg.days ?? cfg.wait_minutes ?? 0);
  if (type === "wait_days") return n * 86400_000;
  if (type === "wait_hours") return n * 3600_000;
  return n * 60_000; // minutes default
}

export type ExecuteOptions = {
  startNodeId?: string;
  retryPolicy?: RetryPolicy;
  persistWaits?: boolean;
  skipWaits?: boolean;
};

export async function executeGraph(
  workspaceId: string,
  graph: RuntimeGraph,
  ctx: RuntimeContext,
  opts: ExecuteOptions = {},
): Promise<ExecutionResult> {
  const started = Date.now();
  const steps: StepLog[] = [];
  const visited = new Set<string>();
  const retry = { ...DEFAULT_RETRY, ...(opts.retryPolicy ?? {}) };

  const startNode = opts.startNodeId
    ? graph.nodes.find((n) => n.id === opts.startNodeId)
    : (graph.nodes.find((n) => n.kind === "trigger") ?? graph.nodes[0]);
  if (!startNode) return { status: "failed", duration_ms: 0, steps: [], error: "empty graph" };

  let queue: RuntimeNode[] = [startNode];
  let error: string | undefined;
  let paused: { node_id: string; at: string } | undefined;

  while (queue.length && steps.length < MAX_STEPS) {
    const node = queue.shift()!;
    if (visited.has(node.id)) continue;
    visited.add(node.id);
    const stepStart = Date.now();

    try {
      if (node.kind === "trigger") {
        steps.push({ node_id: node.id, label: node.label, status: "success", detail: "trigger fired", duration_ms: Date.now() - stepStart, at: new Date().toISOString() });
        queue.push(...nextNodes(graph, node));
      } else if (node.kind === "wait") {
        const waitMs = computeWaitMs(node);
        if (opts.skipWaits || waitMs <= 0) {
          steps.push({ node_id: node.id, label: node.label, status: "skipped", detail: `wait ${waitMs}ms (skipped)`, duration_ms: Date.now() - stepStart, at: new Date().toISOString() });
          queue.push(...nextNodes(graph, node));
        } else if (opts.persistWaits) {
          // Pause: caller enqueues resume at now+waitMs from the *next* node.
          const successors = nextNodes(graph, node);
          const resumeId = successors[0]?.id;
          const resumeAt = new Date(Date.now() + waitMs).toISOString();
          steps.push({ node_id: node.id, label: node.label, status: "paused", detail: `pause until ${resumeAt}`, duration_ms: Date.now() - stepStart, at: new Date().toISOString() });
          if (resumeId) paused = { node_id: resumeId, at: resumeAt };
          break;
        } else {
          steps.push({ node_id: node.id, label: node.label, status: "skipped", detail: `wait ${waitMs}ms (test run)`, duration_ms: Date.now() - stepStart });
          queue.push(...nextNodes(graph, node));
        }
      } else if (node.kind === "condition") {
        const truthy = await evalCondition(node, ctx);
        steps.push({ node_id: node.id, label: node.label, status: "success", detail: truthy ? "true" : "false", duration_ms: Date.now() - stepStart, at: new Date().toISOString() });
        queue.push(...nextNodes(graph, node, truthy ? "true" : "false"));
      } else {
        // Action — retry with backoff
        let attempt = 0;
        let lastErr: unknown;
        while (attempt < Math.max(1, retry.max_attempts)) {
          attempt++;
          try {
            const detail = await runAction(node, ctx, workspaceId);
            steps.push({ node_id: node.id, label: node.label, status: "success", detail, duration_ms: Date.now() - stepStart, attempt, at: new Date().toISOString() });
            lastErr = undefined;
            break;
          } catch (e) {
            lastErr = e;
            if (attempt < retry.max_attempts) {
              await new Promise((r) => setTimeout(r, retry.backoff_ms * Math.pow(2, attempt - 1)));
            }
          }
        }
        if (lastErr) throw lastErr;
        queue.push(...nextNodes(graph, node));
      }
    } catch (e) {
      const msg = (e as Error).message ?? "unknown error";
      steps.push({ node_id: node.id, label: node.label, status: "failed", detail: msg, duration_ms: Date.now() - stepStart, at: new Date().toISOString() });
      error = msg;
      break;
    }
  }

  return {
    status: error ? "failed" : paused ? "paused" : "success",
    duration_ms: Date.now() - started,
    steps,
    error,
    resume_node_id: paused?.node_id,
    resume_at: paused?.at,
    context: ctx,
  };
}
