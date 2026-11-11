// [BYOK · Ahasanul] A workspace's own AI keys: saving (encrypted), listing
// (last four characters only), switching on and off, testing, and handing the
// decrypted keys to aiChat() when the workspace answers with them.

import { sql } from "@/lib/db.server";
import { isPlatformAdmin } from "@/features/users/access.server"; // [ADMIN-WORKSPACE · Ahasanul]

import { forgetAccess } from "./access.server";
import { decryptKey, encryptKey } from "./crypto.server";
import { maskKey, type AiSource, type ByokProvider, type SavedKey } from "./types";

/** Qwen's international endpoint, used when no base URL is given. */
export const QWEN_DEFAULT_BASE_URL = "https://dashscope-intl.aliyuncs.com/compatible-mode/v1";

export async function workspaceRole(userId: string, workspaceId: string): Promise<string> {
  const { rows } = await sql<{ role: string }>(
    `select role::text as role from public.workspace_members
     where workspace_id = $1 and user_id = $2 limit 1`,
    [workspaceId, userId],
  );
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
  if (!rows[0] && (await isPlatformAdmin(userId))) return "owner";
  if (!rows[0]) throw new Error("You don't have access to this workspace.");
  return rows[0].role;
}

/** Keys are for owners and admins only. */
export async function requireKeyManager(userId: string, workspaceId: string): Promise<void> {
  const role = await workspaceRole(userId, workspaceId);
  if (role !== "owner" && role !== "admin") {
    throw new Error("Only workspace owners and admins can manage API keys.");
  }
}

export async function listKeys(workspaceId: string): Promise<SavedKey[]> {
  const { rows } = await sql<{
    provider: ByokProvider;
    key_last4: string;
    base_url: string | null;
    is_enabled: boolean;
    status: SavedKey["status"];
    last_error: string | null;
    last_checked_at: Date | null;
    updated_at: Date;
  }>(
    `select provider, key_last4, base_url, is_enabled, status, last_error, last_checked_at, updated_at
     from public.workspace_ai_keys where workspace_id = $1 order by provider`,
    [workspaceId],
  );
  return rows.map((r) => ({
    provider: r.provider,
    last4: r.key_last4,
    base_url: r.base_url,
    is_enabled: r.is_enabled,
    status: r.status,
    last_error: r.last_error,
    last_checked_at: r.last_checked_at ? new Date(r.last_checked_at).toISOString() : null,
    updated_at: new Date(r.updated_at).toISOString(),
  }));
}

export async function saveKey(params: {
  workspaceId: string;
  userId: string;
  provider: ByokProvider;
  apiKey: string;
  baseUrl: string | null;
}): Promise<void> {
  const key = params.apiKey.trim();
  await sql(
    `insert into public.workspace_ai_keys
       (workspace_id, provider, key_ciphertext, key_last4, base_url, created_by, status, last_error)
     values ($1, $2, $3, $4, $5, $6, 'unknown', null)
     on conflict (workspace_id, provider) do update set
       key_ciphertext = excluded.key_ciphertext, key_last4 = excluded.key_last4,
       base_url = excluded.base_url, status = 'unknown', last_error = null,
       last_checked_at = null, is_enabled = true, updated_at = now()`,
    [
      params.workspaceId,
      params.provider,
      encryptKey(key),
      maskKey(key),
      params.baseUrl,
      params.userId,
    ],
  );
  forgetAccess(params.workspaceId);
  forgetCredentials(params.workspaceId);
}

export async function deleteKey(workspaceId: string, provider: ByokProvider): Promise<void> {
  await sql(`delete from public.workspace_ai_keys where workspace_id = $1 and provider = $2`, [
    workspaceId,
    provider,
  ]);
  forgetAccess(workspaceId);
  forgetCredentials(workspaceId);
}

export async function setKeyEnabled(
  workspaceId: string,
  provider: ByokProvider,
  enabled: boolean,
): Promise<void> {
  await sql(
    `update public.workspace_ai_keys set is_enabled = $3, updated_at = now()
     where workspace_id = $1 and provider = $2`,
    [workspaceId, provider, enabled],
  );
  forgetAccess(workspaceId);
  forgetCredentials(workspaceId);
}

export async function setAiSource(
  workspaceId: string,
  userId: string,
  source: AiSource,
): Promise<void> {
  await sql(
    `insert into public.workspace_ai_settings (workspace_id, ai_source, updated_by, updated_at)
     values ($1, $2, $3, now())
     on conflict (workspace_id) do update set ai_source = excluded.ai_source,
       updated_by = excluded.updated_by, updated_at = now()`,
    [workspaceId, source, userId],
  );
  forgetAccess(workspaceId);
}

export type OwnCredentials = Partial<
  Record<ByokProvider, { apiKey: string; baseUrl: string | null }>
>;

const credCache = new Map<string, { at: number; creds: OwnCredentials }>();

/** The workspace's enabled keys, decrypted, for answering a reply. A key that
 *  can't be decrypted is left out. Cached for 30 seconds. */
export async function ownCredentials(workspaceId: string): Promise<OwnCredentials> {
  const hit = credCache.get(workspaceId);
  if (hit && Date.now() - hit.at < 30_000) return hit.creds;
  const { rows } = await sql<{
    provider: ByokProvider;
    key_ciphertext: string;
    base_url: string | null;
  }>(
    `select provider, key_ciphertext, base_url from public.workspace_ai_keys
     where workspace_id = $1 and is_enabled`,
    [workspaceId],
  );
  const creds: OwnCredentials = {};
  for (const r of rows) {
    const apiKey = decryptKey(r.key_ciphertext);
    if (!apiKey) {
      console.error("[byok] a saved key could not be decrypted", workspaceId, r.provider);
      continue;
    }
    creds[r.provider] = {
      apiKey,
      baseUrl: r.base_url ?? (r.provider === "qwen" ? QWEN_DEFAULT_BASE_URL : null),
    };
  }
  credCache.set(workspaceId, { at: Date.now(), creds });
  return creds;
}

export function forgetCredentials(workspaceId: string): void {
  credCache.delete(workspaceId);
}

export async function recordTest(
  workspaceId: string,
  provider: ByokProvider,
  ok: boolean,
  error: string | null,
): Promise<void> {
  await sql(
    `update public.workspace_ai_keys set status = $3, last_error = $4, last_checked_at = now()
     where workspace_id = $1 and provider = $2`,
    [workspaceId, provider, ok ? "ok" : "rejected", error],
  );
}
