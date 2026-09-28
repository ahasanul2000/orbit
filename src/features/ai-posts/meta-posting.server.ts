// "Enable posting": a Facebook Login of its own, asking only for what
// publishing needs. It reuses the Meta app settings and the signed-state
// helpers from meta-oauth.server without changing them, and saves Pages to
// ai_post_accounts — so the inbox connection in public.integrations is never
// touched by connecting or removing posting.

import {
  exchangeCodeForToken,
  extendToLongLived,
  loadMetaAppConfig,
  signState,
  verifyState,
} from "@/lib/meta-oauth.server";

import { upsertAccount } from "./ai-posts.server";

const GRAPH = "https://graph.facebook.com/v21.0";
const FB_OAUTH = "https://www.facebook.com/v21.0/dialog/oauth";
const STATE_PURPOSE = "ai_posts";
export const POSTING_CALLBACK_PATH = "/api/public/oauth/meta-posting/callback";

// pages_manage_posts, pages_read_engagement and instagram_content_publish need
// Meta App Review before customers outside the app's own roles can grant them.
const POSTING_SCOPES = [
  "pages_show_list",
  "pages_manage_posts",
  "pages_read_engagement",
  "instagram_basic",
  "instagram_content_publish",
  "business_management",
];

function callbackUrl(origin: string): string {
  const base =
    process.env.VITE_PUBLIC_WEBHOOK_BASE_URL || process.env.PUBLIC_WEBHOOK_BASE_URL || origin;
  return `${base.replace(/\/$/, "")}${POSTING_CALLBACK_PATH}`;
}

export async function buildPostingAuthorizeUrl(params: {
  workspaceId: string;
  userId: string;
  origin: string;
}): Promise<string> {
  const cfg = await loadMetaAppConfig();
  if (!cfg.configured || !cfg.app_id || !cfg.app_secret) {
    throw new Error(
      "Facebook isn't set up on this platform yet. Ask your platform admin to add the Meta app.",
    );
  }
  const state = signState(
    { workspace_id: params.workspaceId, user_id: params.userId, purpose: STATE_PURPOSE },
    cfg.app_secret,
  );
  const query = new URLSearchParams({
    client_id: cfg.app_id,
    redirect_uri: callbackUrl(params.origin),
    response_type: "code",
    state,
    scope: POSTING_SCOPES.join(","),
    auth_type: "rerequest",
  });
  return `${FB_OAUTH}?${query.toString()}`;
}

type PageRow = {
  id: string;
  name?: string;
  access_token?: string;
  instagram_business_account?: { id: string; username?: string };
};

/** Finishes the login: swaps the code for a long-lived token and saves every
 *  Page the person allowed. Page tokens from a long-lived user token do not
 *  expire, so scheduled posts keep working. */
export async function completePostingConnect(params: {
  code: string;
  state: string;
  origin: string;
}): Promise<{ pages: number }> {
  const cfg = await loadMetaAppConfig();
  if (!cfg.configured || !cfg.app_id || !cfg.app_secret) {
    throw new Error("Facebook isn't set up on this platform.");
  }

  const verified = verifyState(params.state, cfg.app_secret);
  if (!verified.ok) throw new Error("This sign-in link has expired. Please try again.");
  const { workspace_id, user_id, purpose } = verified.payload as {
    workspace_id: string;
    user_id: string;
    purpose?: string;
  };
  if (purpose !== STATE_PURPOSE || !workspace_id) throw new Error("This sign-in link isn't valid.");

  const short = await exchangeCodeForToken({
    appId: cfg.app_id,
    appSecret: cfg.app_secret,
    redirectUri: callbackUrl(params.origin),
    code: params.code,
  });
  if (!short.ok) throw new Error(`Facebook sign-in failed: ${short.error}`);

  const long = await extendToLongLived({
    appId: cfg.app_id,
    appSecret: cfg.app_secret,
    shortLivedToken: short.access_token,
  });
  const userToken = long.ok ? long.access_token : short.access_token;

  const fields = "id,name,access_token,instagram_business_account{id,username}";
  const res = await fetch(
    `${GRAPH}/me/accounts?fields=${encodeURIComponent(fields)}&limit=100&access_token=${encodeURIComponent(userToken)}`,
  );
  const body = (await res.json().catch(() => ({}))) as {
    data?: PageRow[];
    error?: { message?: string };
  };
  if (!res.ok || body.error) {
    throw new Error(`Couldn't read your Facebook Pages: ${body.error?.message ?? res.status}`);
  }

  const pages = (body.data ?? []).filter((p) => p.id && p.access_token);
  if (pages.length === 0) {
    throw new Error("No Facebook Pages were shared. Try again and select at least one Page.");
  }

  for (const page of pages) {
    await upsertAccount({
      workspaceId: workspace_id,
      userId: user_id ?? null,
      pageId: page.id,
      pageName: page.name ?? null,
      pageAccessToken: page.access_token!,
      igBusinessId: page.instagram_business_account?.id ?? null,
      igUsername: page.instagram_business_account?.username ?? null,
    });
  }
  return { pages: pages.length };
}
