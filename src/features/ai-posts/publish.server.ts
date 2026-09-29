// Publishing approved posts to Facebook Pages and their Instagram accounts.
// One post can go to several Pages; each Page and platform is published and
// recorded on its own.
//
// The scheduler claims due posts with a single UPDATE ... SKIP LOCKED, so two
// cron calls landing together cannot publish the same post twice. A Page and
// platform that already succeeded is never posted again: a retry after a
// partial failure only sends what is missing.

import { sql } from "@/lib/db.server";

import { sqlRows } from "./ai-posts.server";
import { targetsFor, type TargetCredentials } from "./targets.server";
import { publicImageUrl, readStoredImage } from "./storage.server";
import {
  resultKey,
  summarizeResults,
  type AiPost,
  type PlatformResult,
  type PostResults,
} from "./types";

const GRAPH = "https://graph.facebook.com/v21.0";

type GraphError = { message?: string; code?: number; error_subcode?: number };

/** Graph errors, in words a customer can act on. */
export function explainGraphError(error: GraphError | undefined, status: number): string {
  const code = error?.code;
  if (code === 190)
    return "The Facebook connection has expired. Reconnect the Page in Settings → Integrations.";
  if (code === 10 || code === 200 || (code && code >= 200 && code < 300)) {
    return "Orbit isn't allowed to post to this Page yet. Reconnect it in Settings → Integrations and allow posting (Meta may still be reviewing the app's posting permission).";
  }
  if (code === 368)
    return "Facebook has temporarily blocked posting from this Page. Try again later.";
  if (code === 9004 || code === 36003)
    return "Instagram couldn't use this image. Try a different picture.";
  return error?.message
    ? `Meta said: ${error.message}`
    : `Meta returned an error (HTTP ${status}).`;
}

/** The fields this file reads from any Graph response. */
type GraphBody = {
  error?: GraphError;
  id?: string;
  post_id?: string;
  status_code?: string;
  permalink?: string;
};

async function graphJson(res: Response): Promise<{ ok: boolean; status: number; body: GraphBody }> {
  const body = (await res.json().catch(() => ({}))) as GraphBody;
  return { ok: res.ok && !body?.error, status: res.status, body };
}

async function graphPost(path: string, token: string, fields: Record<string, string>) {
  const res = await fetch(`${GRAPH}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...fields, access_token: token }),
  });
  return graphJson(res);
}

async function graphGet(path: string, token: string) {
  const sep = path.includes("?") ? "&" : "?";
  return graphJson(await fetch(`${GRAPH}${path}${sep}access_token=${encodeURIComponent(token)}`));
}

/* ------------------------------------------------------------------ */
/*  Facebook                                                           */
/* ------------------------------------------------------------------ */

async function publishToFacebook(post: AiPost, target: TargetCredentials): Promise<PlatformResult> {
  if (!target.page_token) {
    return {
      ok: false,
      error:
        "This Page isn't connected for Facebook. Connect it under Settings → Integrations → Facebook Messenger.",
    };
  }
  const token = target.page_token;

  if (!post.image_url) {
    const r = await graphPost(`/${target.page_id}/feed`, token, { message: post.caption });
    if (!r.ok) return { ok: false, error: explainGraphError(r.body?.error, r.status) };
    return { ok: true, id: r.body.id, url: `https://www.facebook.com/${r.body.id}` };
  }

  // The image goes up as a file rather than a link, so it works even when
  // this server is not reachable from the internet (local development).
  const image = await readStoredImage(post.workspace_id, post.image_url);
  const form = new FormData();
  form.set("source", new Blob([new Uint8Array(image.bytes)], { type: image.mime }), image.fileName);
  form.set("message", post.caption);
  form.set("published", "true");
  form.set("access_token", token);
  const r = await graphJson(
    await fetch(`${GRAPH}/${target.page_id}/photos`, { method: "POST", body: form }),
  );
  if (!r.ok) return { ok: false, error: explainGraphError(r.body?.error, r.status) };
  const postId = r.body.post_id ?? r.body.id;
  return { ok: true, id: postId, url: `https://www.facebook.com/${postId}` };
}

/* ------------------------------------------------------------------ */
/*  Instagram                                                          */
/* ------------------------------------------------------------------ */

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function publishToInstagram(
  post: AiPost,
  target: TargetCredentials,
): Promise<PlatformResult> {
  if (!target.ig_business_id || !target.ig_token) {
    return {
      ok: false,
      error:
        "This Page's Instagram isn't connected. Connect it under Settings → Integrations → Instagram Direct.",
    };
  }
  if (!post.image_url) return { ok: false, error: "Instagram needs an image." };

  const token = target.ig_token;
  const igId = target.ig_business_id;

  // Instagram fetches the image itself, so it needs a public address.
  const container = await graphPost(`/${igId}/media`, token, {
    image_url: publicImageUrl(post.image_url),
    caption: post.caption,
  });
  if (!container.ok)
    return { ok: false, error: explainGraphError(container.body?.error, container.status) };
  const creationId = String(container.body.id);

  // Images are usually ready at once; give Instagram a few seconds if not.
  for (let attempt = 0; attempt < 6; attempt++) {
    const status = await graphGet(`/${creationId}?fields=status_code`, token);
    const code = status.body?.status_code;
    if (code === "FINISHED") break;
    if (code === "ERROR" || code === "EXPIRED") {
      return { ok: false, error: "Instagram couldn't process the image. Try a different picture." };
    }
    await wait(2000);
  }

  const published = await graphPost(`/${igId}/media_publish`, token, { creation_id: creationId });
  if (!published.ok)
    return { ok: false, error: explainGraphError(published.body?.error, published.status) };
  const mediaId = String(published.body.id);

  const link = await graphGet(`/${mediaId}?fields=permalink`, token);
  return { ok: true, id: mediaId, url: link.body?.permalink };
}

/* ------------------------------------------------------------------ */
/*  Running a post                                                     */
/* ------------------------------------------------------------------ */

const POST_COLUMNS = `id, workspace_id, page_ids, caption, image_url, image_prompt, platforms,
  scheduled_at, status, results, error, approved_at, published_at, created_at, updated_at`;

/** Publishes a post that has already been claimed (status 'publishing'). */
export async function publishClaimed(post: AiPost): Promise<AiPost> {
  const results: PostResults = { ...(post.results ?? {}) };
  const pages = await targetsFor(post.workspace_id, post.page_ids ?? []);

  for (const { pageId, target } of pages) {
    for (const platform of post.platforms) {
      const key = resultKey(pageId, platform);
      if (results[key]?.ok) continue;
      if (!target) {
        results[key] = {
          ok: false,
          error: "This Page isn't connected any more. Reconnect it under Settings → Integrations.",
        };
        continue;
      }
      try {
        const outcome =
          platform === "facebook"
            ? await publishToFacebook(post, target)
            : await publishToInstagram(post, target);
        results[key] = { ...outcome, page_name: target.page_name ?? undefined };
      } catch (error) {
        console.error("[ai-posts] publish failed", post.id, pageId, platform, error);
        results[key] = {
          ok: false,
          error: "Couldn't reach Meta. Please try again.",
          page_name: target.page_name ?? undefined,
        };
      }
    }
  }

  const pageIds = pages.map((p) => p.pageId);
  const { allOk, anyOk, failures } =
    pageIds.length === 0
      ? {
          allOk: false,
          anyOk: false,
          failures: ["No Facebook Page is connected. Connect one under Settings → Integrations."],
        }
      : summarizeResults(pageIds, post.platforms, results);

  const { rows } = await sqlRows<AiPost>(
    `update public.ai_posts
     set status = $2, results = $3, error = $4, page_ids = $6,
         published_at = case when $5 then coalesce(published_at, now()) else published_at end,
         updated_at = now()
     where id = $1
     returning ${POST_COLUMNS}`,
    [
      post.id,
      allOk ? "posted" : "failed",
      JSON.stringify(results),
      failures.join(" · ") || null,
      anyOk,
      // Record which Page "empty" resolved to, so the result reads correctly.
      pageIds,
    ],
  );
  return rows[0];
}

/** Called every minute by the cron route. */
export async function runDuePosts(
  limit = 10,
): Promise<{ processed: number; posted: number; failed: number }> {
  // A post stuck in 'publishing' means the process died mid-way. Don't retry
  // it blindly (it may already be live); mark it so a person can check.
  await sql(
    `update public.ai_posts
     set status = 'failed', error = 'Publishing was interrupted. Check the Page, then retry if the post is missing.',
         updated_at = now()
     where status = 'publishing' and updated_at < now() - interval '15 minutes'`,
  );

  const { rows: claimed } = await sqlRows<AiPost>(
    `update public.ai_posts set status = 'publishing', updated_at = now()
     where id in (
       select id from public.ai_posts
       where status = 'scheduled' and scheduled_at <= now()
       order by scheduled_at
       limit $1
       for update skip locked
     )
     returning ${POST_COLUMNS}`,
    [limit],
  );

  let posted = 0;
  let failed = 0;
  for (const post of claimed) {
    const done = await publishClaimed(post);
    if (done.status === "posted") posted++;
    else failed++;
  }
  return { processed: claimed.length, posted, failed };
}
