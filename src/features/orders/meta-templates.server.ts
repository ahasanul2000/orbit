// [ORDERS · Ahasanul] Meta utility templates: order messages after 24 hours on
// Messenger. Each Facebook Page gets its own English copy of the five order
// templates at Meta; once Meta approves one, it's used when the customer's
// last message is more than 24 hours old.
//
// Needs the page connected with the pages_utility_messaging permission
// (see meta-oauth.server.ts). Without it Meta refuses, and the error is shown
// next to the template.

import { sql } from "@/lib/db.server";

import { listTemplates } from "./orders.server";
import {
  META_EXAMPLES,
  MESSAGE_STATUSES,
  renderMetaText,
  toMetaTemplate,
  type MetaPage,
  type MetaTemplateRow,
  type MessageStatus,
  type TemplateField,
} from "./types";

// Utility templates (and named fields) are newer than the version the rest of
// the app uses for Messenger.
const GRAPH = "https://graph.facebook.com/v27.0";

type Page = { id: string; name: string; page_id: string; token: string };

/** The parts of Meta's answers we read. */
type GraphBody = {
  id?: string;
  status?: string;
  category?: string;
  message_id?: string;
  data?: { name?: string; status?: string; category?: string; rejected_reason?: string }[];
  error?: { message?: string; error_user_title?: string; error_user_msg?: string };
};

async function graph(
  method: "GET" | "POST",
  path: string,
  token: string,
  body?: unknown,
): Promise<{ ok: boolean; body: GraphBody }> {
  const res = await fetch(`${GRAPH}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { ok: res.ok, body: (await res.json().catch(() => ({}))) as GraphBody };
}

function graphError(body: GraphBody): string {
  const e = body?.error;
  if (!e) return "Meta didn't answer.";
  return [e.error_user_title, e.error_user_msg ?? e.message].filter(Boolean).join(": ");
}

/** The workspace's connected Facebook Pages (Messenger). */
async function pages(workspaceId: string, integrationId?: string): Promise<Page[]> {
  const { rows } = await sql<Page>(
    `select id, coalesce(metadata->>'display_name', 'Facebook Page') as name,
            credentials->>'page_id' as page_id, credentials->>'access_token' as token
       from public.integrations
      where workspace_id = $1 and provider = 'messenger' and status = 'connected'
        and credentials->>'page_id' is not null and credentials->>'access_token' is not null
        ${integrationId ? "and id = $2" : ""}
      order by name`,
    integrationId ? [workspaceId, integrationId] : [workspaceId],
  );
  return rows;
}

async function rowsFor(workspaceId: string): Promise<MetaTemplateRow[]> {
  const { rows } = await sql<MetaTemplateRow & { updated_at: Date | string }>(
    `select integration_id, status, meta_name, meta_status, reason, updated_at
       from public.order_meta_templates where workspace_id = $1`,
    [workspaceId],
  );
  return rows.map((r) => ({ ...r, updated_at: new Date(r.updated_at).toISOString() }));
}

async function save(
  workspaceId: string,
  integrationId: string,
  status: MessageStatus,
  t: {
    meta_name: string;
    meta_id: string | null;
    meta_status: string;
    reason: string | null;
    body: string;
    params: string[];
  },
): Promise<void> {
  await sql(
    `insert into public.order_meta_templates
       (integration_id, status, workspace_id, meta_name, meta_id, meta_status, reason, body, params)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (integration_id, status) do update
       set meta_name = excluded.meta_name, meta_id = excluded.meta_id,
           meta_status = excluded.meta_status, reason = excluded.reason,
           body = excluded.body, params = excluded.params,
           submitted_at = now(), updated_at = now()`,
    [
      integrationId,
      status,
      workspaceId,
      t.meta_name,
      t.meta_id,
      t.meta_status,
      t.reason,
      t.body,
      t.params,
    ],
  );
}

/** Each Facebook Page with where its five templates stand at Meta. */
export async function listMetaPages(workspaceId: string): Promise<MetaPage[]> {
  const [list, rows] = await Promise.all([pages(workspaceId), rowsFor(workspaceId)]);
  return list.map((p) => ({
    id: p.id,
    name: p.name,
    templates: rows.filter((r) => r.integration_id === p.id),
  }));
}

/** Meta calls an order update "MARKETING" when it reads like an offer; we can't use that. */
function outcome(
  category: unknown,
  status: unknown,
): { meta_status: string; reason: string | null } {
  const s = String(status ?? "PENDING").toUpperCase();
  if (category && String(category).toUpperCase() !== "UTILITY") {
    return {
      meta_status: "REJECTED",
      reason: `Meta classed it as ${String(category).toLowerCase()}, not an order update. Make the text a plain order update.`,
    };
  }
  return { meta_status: s, reason: null };
}

/**
 * Sends this page's templates to Meta: every switched-on status whose text
 * isn't already pending or approved there. An edited text goes as a new
 * template (its name changes with the text).
 */
export async function submitToMeta(workspaceId: string, integrationId: string): Promise<MetaPage> {
  const page = (await pages(workspaceId, integrationId))[0];
  if (!page) throw new Error("This Facebook Page isn't connected.");
  const [templates, existing] = await Promise.all([
    listTemplates(workspaceId),
    rowsFor(workspaceId),
  ]);

  for (const t of templates) {
    if (!t.is_enabled) continue;
    const conv = toMetaTemplate(t.status, t.body_en);
    if (!conv.ok) {
      await save(workspaceId, page.id, t.status, {
        meta_name: "",
        meta_id: null,
        meta_status: "ERROR",
        reason: conv.error,
        body: t.body_en,
        params: [],
      });
      continue;
    }
    const { draft } = conv;
    const have = existing.find((r) => r.integration_id === page.id && r.status === t.status);
    if (have?.meta_name === draft.name && ["PENDING", "APPROVED"].includes(have.meta_status))
      continue;

    const res = await graph("POST", `/${page.page_id}/message_templates`, page.token, {
      name: draft.name,
      language: "en",
      category: "UTILITY",
      parameter_format: "NAMED",
      components: [
        {
          type: "BODY",
          text: draft.text,
          ...(draft.params.length
            ? {
                example: {
                  body_text_named_params: draft.params.map((p) => ({
                    param_name: p,
                    example: META_EXAMPLES[p],
                  })),
                },
              }
            : {}),
        },
      ],
    });
    const result = res.ok
      ? outcome(res.body?.category, res.body?.status)
      : { meta_status: "ERROR", reason: graphError(res.body) };
    await save(workspaceId, page.id, t.status, {
      meta_name: draft.name,
      meta_id: res.body?.id ?? null,
      body: draft.text,
      params: draft.params,
      ...result,
    });
  }
  return (await listMetaPages(workspaceId)).find((p) => p.id === page.id)!;
}

/** Asks Meta where this page's templates stand now (approved, rejected and why). */
export async function refreshFromMeta(
  workspaceId: string,
  integrationId: string,
): Promise<MetaPage> {
  const page = (await pages(workspaceId, integrationId))[0];
  if (!page) throw new Error("This Facebook Page isn't connected.");
  const mine = (await rowsFor(workspaceId)).filter(
    (r) => r.integration_id === page.id && r.meta_name,
  );
  for (const r of mine) {
    const q = `/${page.page_id}/message_templates?name=${encodeURIComponent(r.meta_name)}`;
    let res = await graph("GET", `${q}&fields=id,name,status,category,rejected_reason`, page.token);
    // Not every field is offered on every page; fall back to the defaults.
    if (!res.ok) res = await graph("GET", q, page.token);
    if (!res.ok) continue;
    const found = (res.body?.data ?? []).find((t) => t?.name === r.meta_name);
    if (!found?.status) continue;
    const o = outcome(found.category, found.status);
    const reason =
      o.reason ??
      (found.rejected_reason && found.rejected_reason !== "NONE"
        ? String(found.rejected_reason).replaceAll("_", " ").toLowerCase()
        : null);
    await sql(
      `update public.order_meta_templates set meta_status = $3, reason = $4, updated_at = now()
        where integration_id = $1 and status = $2`,
      [page.id, r.status, o.meta_status, reason],
    );
  }
  return (await listMetaPages(workspaceId)).find((p) => p.id === page.id)!;
}

/**
 * Sends the order's message with the page's approved template. Returns null
 * when there's no approved template for this status (nothing is sent).
 */
export async function sendWithTemplate(
  integrationId: string,
  status: MessageStatus,
  psid: string,
  values: Record<TemplateField, string>,
): Promise<{ ok: boolean; text: string; externalId: string | null; error: string | null } | null> {
  if (!MESSAGE_STATUSES.includes(status)) return null;
  const { rows } = await sql<{
    meta_name: string;
    body: string;
    params: TemplateField[];
    page_id: string;
    token: string;
  }>(
    `select t.meta_name, t.body, t.params,
            i.credentials->>'page_id' as page_id, i.credentials->>'access_token' as token
       from public.order_meta_templates t
       join public.integrations i on i.id = t.integration_id
      where t.integration_id = $1 and t.status = $2 and t.meta_status = 'APPROVED'
      limit 1`,
    [integrationId, status],
  );
  const t = rows[0];
  if (!t?.page_id || !t.token) return null;
  const text = renderMetaText(t.body, values);
  const res = await graph("POST", `/${t.page_id}/messages`, t.token, {
    recipient: { id: psid },
    messaging_type: "UTILITY",
    message: {
      template: {
        name: t.meta_name,
        language: { code: "en" },
        components: [
          {
            type: "body",
            parameters: t.params.map((p) => ({
              type: "text",
              parameter_name: p,
              // Meta refuses line breaks and long runs of spaces in a field.
              text: values[p].replace(/\s+/g, " ").slice(0, 900),
            })),
          },
        ],
      },
    },
  });
  return {
    ok: res.ok,
    text,
    externalId: res.body?.message_id ?? null,
    error: res.ok ? null : graphError(res.body),
  };
}
