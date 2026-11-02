// The Pages AI Posts can publish to: the ones connected in Settings →
// Integrations (public.integrations). Nothing is connected from AI Posts
// itself — one connection serves both the inbox and posting.
//
// A Messenger connection gives the Page's token (Facebook posts); an
// Instagram connection gives the linked Instagram business account. Posting
// also needs the posting permissions on that connection, which this file
// checks with Meta so the page can say when a reconnect is needed.

import { sql } from "@/lib/db.server";
import { loadMetaAppConfig } from "@/lib/meta-oauth.server";

import type { PostTarget } from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

type IntegrationRow = {
  id: string; // [ROLE-FIX · Ahasanul] helpers are filtered by it
  provider: "messenger" | "instagram";
  credentials: { page_id?: string; ig_business_id?: string; access_token?: string } | null;
  metadata: { display_name?: string } | null;
  external_account_id: string | null;
};

async function connectedRows(workspaceId: string): Promise<IntegrationRow[]> {
  const { rows } = await sql<IntegrationRow>(
    `select id, provider, credentials, metadata, external_account_id
     from public.integrations
     where workspace_id = $1 and provider in ('messenger', 'instagram') and status = 'connected'
     order by connected_at nulls last`,
    [workspaceId],
  );
  return rows;
}

/** [ROLE-FIX · Ahasanul] A helper's rows are their assigned channels. */
async function rowsFor(workspaceId: string, userId?: string): Promise<IntegrationRow[]> {
  const rows = await connectedRows(workspaceId);
  if (!userId) return rows;
  const memberRes = await sql(
    `SELECT role, assigned_channels FROM public.workspace_members WHERE workspace_id = $1 AND user_id = $2 LIMIT 1`,
    [workspaceId, userId],
  );
  const member = memberRes.rows[0];
  if (!member || member.role === "owner") return rows;
  const assigned = Array.isArray(member.assigned_channels) ? member.assigned_channels : [];
  return rows.filter((r) => assigned.includes(r.id));
}

function pageIdOf(row: IntegrationRow): string | null {
  return (
    row.credentials?.page_id ?? (row.provider === "messenger" ? row.external_account_id : null)
  );
}

/** Tokens for one Page, for publishing. */
export type TargetCredentials = {
  page_id: string;
  page_name: string | null;
  page_token: string | null;
  ig_business_id: string | null;
  ig_token: string | null;
};

function credentialsFrom(rows: IntegrationRow[], pageId: string): TargetCredentials | null {
  const fb = rows.find((r) => r.provider === "messenger" && pageIdOf(r) === pageId);
  const ig = rows.find((r) => r.provider === "instagram" && pageIdOf(r) === pageId);
  if (!fb && !ig) return null;
  return {
    page_id: pageId,
    page_name: fb?.metadata?.display_name ?? ig?.metadata?.display_name ?? null,
    page_token: fb?.credentials?.access_token ?? null,
    ig_business_id: ig?.credentials?.ig_business_id ?? null,
    ig_token: ig?.credentials?.access_token ?? null,
  };
}

/** Credentials for each Page a post goes to. An empty list means the
 *  workspace's first connected Page. A Page that has since been disconnected
 *  comes back as null, so its result can say so. */
export async function targetsFor(
  workspaceId: string,
  pageIds: string[],
): Promise<Array<{ pageId: string; target: TargetCredentials | null }>> {
  const rows = await connectedRows(workspaceId);
  const wanted = pageIds.length
    ? pageIds
    : [rows.map(pageIdOf).find(Boolean)].filter((id): id is string => Boolean(id));
  return wanted.map((pageId) => ({ pageId, target: credentialsFrom(rows, pageId) }));
}

/** Keeps only the Page ids actually connected to this workspace. */
/** [ROLE-FIX · Ahasanul] The workspace's connected Pages this user isn't assigned. */
export async function otherPageIds(workspaceId: string, userId: string): Promise<Set<string>> {
  const [all, mine] = await Promise.all([
    connectedRows(workspaceId),
    rowsFor(workspaceId, userId),
  ]);
  const own = new Set(mine.map(pageIdOf));
  return new Set(all.map(pageIdOf).filter((id): id is string => !!id && !own.has(id)));
}

export async function connectedPageIds(
  workspaceId: string,
  pageIds: string[],
  userId?: string, // [ROLE-FIX · Ahasanul] a helper's own Pages only
): Promise<string[]> {
  const rows = await rowsFor(workspaceId, userId);
  const known = new Set(rows.map(pageIdOf).filter(Boolean));
  return [...new Set(pageIds)].filter((id) => known.has(id));
}

/** The permissions a token carries, asked of Meta with the app's own token.
 *  Null when Meta can't be asked (no app configured, network down). */
async function grantedScopes(token: string): Promise<Set<string> | null> {
  try {
    const cfg = await loadMetaAppConfig();
    if (!cfg.app_id || !cfg.app_secret) return null;
    const url = `${GRAPH}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(`${cfg.app_id}|${cfg.app_secret}`)}`;
    const res = await fetch(url);
    const body = (await res.json().catch(() => ({}))) as {
      data?: { is_valid?: boolean; scopes?: string[] };
    };
    if (!res.ok || !body.data) return null;
    if (body.data.is_valid === false) return new Set();
    return new Set(body.data.scopes ?? []);
  } catch {
    return null;
  }
}

export async function listTargets(workspaceId: string, userId?: string): Promise<PostTarget[]> {
  const rows = await rowsFor(workspaceId, userId);
  const byPage = new Map<string, { fb?: IntegrationRow; ig?: IntegrationRow }>();
  for (const row of rows) {
    const pageId = pageIdOf(row);
    if (!pageId) continue;
    const entry = byPage.get(pageId) ?? {};
    if (row.provider === "messenger") entry.fb ??= row;
    else entry.ig ??= row;
    byPage.set(pageId, entry);
  }

  return Promise.all(
    [...byPage.entries()].map(async ([pageId, { fb, ig }]) => {
      const [fbScopes, igScopes] = await Promise.all([
        fb?.credentials?.access_token ? grantedScopes(fb.credentials.access_token) : null,
        ig?.credentials?.access_token ? grantedScopes(ig.credentials.access_token) : null,
      ]);
      return {
        page_id: pageId,
        // The Messenger row carries the Page's name; the Instagram one its username.
        page_name: fb?.metadata?.display_name ?? null,
        facebook: Boolean(fb),
        ig_username: ig ? (ig.metadata?.display_name ?? null) : null,
        instagram: Boolean(ig),
        can_post_facebook: fb ? (fbScopes ? fbScopes.has("pages_manage_posts") : null) : false,
        can_post_instagram: ig
          ? igScopes
            ? igScopes.has("instagram_content_publish")
            : null
          : false,
      };
    }),
  );
}
