// Server-only AI module to match social media posts (Facebook & Instagram)
// with workspace catalog products, storing links in public.social_posts.

import { createHash } from "node:crypto";

import { sql } from "@/lib/db.server";
import { aiChat } from "@/lib/ai-provider.server";
import type { CatalogItem } from "@/lib/inventory.types";

// [POST-MATCH · Ahasanul] A post is matched once. The answer is saved with a
// fingerprint of the post and the inventory; while neither changes, later
// syncs and comments reuse it instead of asking the AI again (every sync used
// to re-ask about every unlinked post, cover photos included). The AI that
// answers is the Page's own agent's model, billed to that Page.

/** What the answer depends on: the post's text and picture, and which
 *  products exist (names and codes). A price or stock change doesn't change
 *  which product a post is about, so it doesn't count. */
function matchFingerprint(
  post: { caption?: string | null; media_url?: string | null },
  items: Array<{ id: string; name: string; sku?: string | null }>,
): string {
  const products = items
    .map((it) => `${it.id}:${it.name}:${it.sku ?? ""}`)
    .sort()
    .join(",");
  return createHash("sha1")
    .update(`${(post.caption ?? "").trim()}|${post.media_url ?? ""}|${products}`)
    .digest("hex")
    .slice(0, 16);
}

type SavedMatch = {
  integration_id: string | null;
  linked_product_id: string | null;
  product_metadata: {
    matched_by?: string;
    fingerprint?: string;
    matched?: boolean;
    product_name?: string | null;
    confidence?: number;
    reason?: string;
  } | null;
};

/** The model of the agent that answers on this Page, else ChatGPT. */
async function pageAgentModel(workspaceId: string, integrationId: string | null): Promise<string> {
  try {
    const { rows } = await sql<{ model: string }>(
      `select a.model from public.ai_agents a
        where a.is_active and a.workspace_id = $1
        order by (a.id in (select d.agent_id from public.agent_deployments d
                            where d.integration_id = $2 and d.is_enabled)) desc
        limit 1`,
      [workspaceId, integrationId],
    );
    return rows[0]?.model || "brand/chatgpt";
  } catch {
    return "brand/chatgpt";
  }
}

export interface PostProductMatchResult {
  matched: boolean;
  productId: string | null;
  productName: string | null;
  confidence: number;
  reason: string;
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Match an individual social post with catalog inventory items using
 * rule-based heuristics and AI semantic reasoning.
 */
export async function matchPostToCatalog(
  workspaceId: string,
  post: {
    id: string;
    caption?: string | null;
    media_url?: string | null;
    media_type?: string | null;
    platform?: string | null;
    channelId?: string | null;
  },
): Promise<PostProductMatchResult> {
  if (!workspaceId || !post.id) {
    return {
      matched: false,
      productId: null,
      productName: null,
      confidence: 0,
      reason: "Missing workspaceId or post.id",
    };
  }

  // 1. Fetch active catalog items for this workspace (filtered by channel if provided)
  let queryText = `
    SELECT id, name, sku, price, compare_at_price, currency, status,
           specification, warranty, attributes, tags, action_url, stock_quantity, track_stock, assigned_channels
    FROM public.catalog_items
    WHERE workspace_id = $1 AND status = 'active'
  `;
  const queryParams: unknown[] = [workspaceId];
  if (post.channelId) {
    queryText += ` AND (assigned_channels IS NULL OR assigned_channels = '[]'::jsonb OR assigned_channels ? $2)`;
    queryParams.push(post.channelId);
  }
  queryText += ` ORDER BY updated_at DESC LIMIT 200;`;

  const catalogRes = await sql<CatalogItem>(queryText, queryParams);

  const items = catalogRes.rows;
  if (!items || items.length === 0) {
    return {
      matched: false,
      productId: null,
      productName: null,
      confidence: 0,
      reason: "No active catalog products in workspace inventory",
    };
  }

  // [POST-MATCH · Ahasanul] Already answered for this post and inventory, or
  // set by a person: reuse it.
  const fingerprint = matchFingerprint(post, items);
  const { rows: savedRows } = await sql<SavedMatch>(
    `SELECT integration_id, linked_product_id, product_metadata FROM public.social_posts WHERE id = $1;`,
    [post.id],
  );
  const saved = savedRows[0];
  const meta = saved?.product_metadata;
  if (meta && (meta.matched_by === "manual" || meta.fingerprint === fingerprint)) {
    return {
      matched: Boolean(saved.linked_product_id),
      productId: saved.linked_product_id,
      productName: meta.product_name ?? null,
      confidence: meta.confidence ?? 0,
      reason: meta.reason ?? "Saved match",
    };
  }

  const captionClean = (post.caption || "").trim();
  const captionLower = captionClean.toLowerCase();

  // If no caption and no media, cannot match
  if (!captionClean && !post.media_url) {
    const emptyResult: PostProductMatchResult = {
      matched: false,
      productId: null,
      productName: null,
      confidence: 0,
      reason: "Post has no caption and no media",
    };
    await recordMatchResult(post.id, emptyResult, fingerprint);
    return emptyResult;
  }

  // 2. Fast Rule-Based Heuristic Matching
  // A. Check exact SKU match (at least 3 characters)
  for (const item of items) {
    const sku = (item.sku || "").trim();
    if (sku.length >= 3) {
      const skuRegex = new RegExp(`(?:^|[\\s,#-/])(${escapeRegExp(sku)})(?:[\\s,#-/]|$)`, "i");
      if (skuRegex.test(captionClean)) {
        const result: PostProductMatchResult = {
          matched: true,
          productId: item.id,
          productName: item.name,
          confidence: 0.98,
          reason: `Matched by product code / SKU (${item.sku}) in post caption`,
        };
        await recordMatchResult(post.id, result, fingerprint);
        return result;
      }
    }
  }

  // B. Check exact product name match (if name is distinctive and >= 6 characters)
  for (const item of items) {
    const nameClean = item.name.trim().toLowerCase();
    if (nameClean.length >= 6 && captionLower.includes(nameClean)) {
      const result: PostProductMatchResult = {
        matched: true,
        productId: item.id,
        productName: item.name,
        confidence: 0.95,
        reason: `Exact product name found in post caption: "${item.name}"`,
      };
      await recordMatchResult(post.id, result, fingerprint);
      return result;
    }
  }

  // 3. AI Semantic LLM Matching
  // Used when heuristics don't give a 100% conclusive match
  try {
    const productCandidates = items.slice(0, 70).map((it, idx) => ({
      index: idx + 1,
      id: it.id,
      name: it.name,
      sku: it.sku || "N/A",
      price: `${it.price} ${it.currency || "BDT"}`,
      specs: (it.specification || "").slice(0, 150),
    }));

    const systemPrompt = [
      "You are an expert e-commerce catalog matching AI for Facebook & Instagram posts.",
      "Your objective is to determine if a social media post (its caption, photo description, or media) is advertising, showcasing, or talking about one specific product from the verified inventory list.",
      "",
      "STRICT RULES:",
      "1. If the post is clearly promoting or presenting a product from the list, return matched: true, productId, confidence (0.60 to 1.0), and a concise explanation.",
      "2. If the post is a general post (e.g. cover photo update, profile picture update, Eid/Puja/holiday greeting, employee update, motivational quote, life event) or about a product NOT in the inventory list, return matched: false, productId: null, confidence: 0.0, and the reason.",
      "3. NEVER hallucinate or guess a match for unrelated posts.",
      "4. Output STRICT JSON only. Format:",
      `{
  "matched": boolean,
  "productId": "string (uuid) or null",
  "confidence": number,
  "reason": "short explanation"
}`,
    ].join("\n");

    const userPrompt = [
      "POST TO ANALYZE:",
      `- Platform: ${post.platform || "facebook"}`,
      `- Caption: "${captionClean || "(No caption)"}"`,
      `- Media Type: ${post.media_type || "image"}`,
      `- Media URL: ${post.media_url || "None"}`,
      "",
      "AVAILABLE INVENTORY PRODUCTS:",
      JSON.stringify(productCandidates, null, 2),
    ].join("\n");

    // [POST-MATCH · Ahasanul] The Page's agent's model, billed to that Page.
    const integrationId = saved?.integration_id ?? null;
    const res = await aiChat(
      {
        model: await pageAgentModel(workspaceId, integrationId),
        temperature: 0.1,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      },
      { workspaceId, integrationId, feature: "post_matching" },
    );

    if (res.ok) {
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = json.choices?.[0]?.message?.content?.trim() || "";
      const cleanJson = rawContent.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
      const parsed = JSON.parse(cleanJson);

      if (parsed && typeof parsed.matched === "boolean") {
        const matchedItem = parsed.matched && parsed.productId
          ? items.find((i) => i.id === parsed.productId)
          : null;

        const result: PostProductMatchResult = {
          matched: Boolean(matchedItem),
          productId: matchedItem ? matchedItem.id : null,
          productName: matchedItem ? matchedItem.name : null,
          confidence: matchedItem ? Number(parsed.confidence) || 0.85 : 0,
          reason: parsed.reason || (matchedItem ? "AI matched post to product" : "No matching catalog product found"),
        };

        await recordMatchResult(post.id, result, fingerprint);
        return result;
      }
    }
  } catch (err) {
    console.warn("[post-product-matcher] AI semantic matching failed:", err);
  }

  // Fallback if AI call errors or produces invalid JSON
  const fallbackResult: PostProductMatchResult = {
    matched: false,
    productId: null,
    productName: null,
    confidence: 0,
    reason: "Heuristic and AI matching inconclusive",
  };
  await recordMatchResult(post.id, fallbackResult);
  return fallbackResult;
}

/**
 * Persist the match result in the database table `public.social_posts`
 */
async function recordMatchResult(
  postId: string,
  result: PostProductMatchResult,
  /** [POST-MATCH · Ahasanul] Set when the answer is final for this post and
   *  inventory; left out when the AI failed, so the next sync tries again. */
  fingerprint?: string,
) {
  try {
    const metadata = {
      fingerprint,
      matched_by: "ai",
      matched_at: new Date().toISOString(),
      matched: result.matched,
      product_name: result.productName,
      confidence: result.confidence,
      reason: result.reason,
    };

    await sql(
      `UPDATE public.social_posts
       SET linked_product_id = $1,
           product_metadata = $2,
           updated_at = NOW()
       WHERE id = $3;`,
      [result.productId, JSON.stringify(metadata), postId],
    );
  } catch (err) {
    console.error("[post-product-matcher] Failed to record match result:", err);
  }
}

/**
 * Background auto-matcher for all unlinked posts in a workspace / integration
 */
export async function autoMatchAllUnlinkedPosts(
  workspaceId: string,
  integrationId?: string,
): Promise<{ total: number; matchedCount: number }> {
  try {
    const query = integrationId
      ? `SELECT id, caption, media_url, media_type, platform
         FROM public.social_posts
         WHERE workspace_id = $1 
           AND integration_id = $2
           AND linked_product_id IS NULL
           AND (product_metadata->>'matched_by' IS NULL OR product_metadata->>'matched_by' != 'manual')
         ORDER BY posted_at DESC
         LIMIT 60;`
      : `SELECT id, caption, media_url, media_type, platform
         FROM public.social_posts
         WHERE workspace_id = $1 
           AND linked_product_id IS NULL
           AND (product_metadata->>'matched_by' IS NULL OR product_metadata->>'matched_by' != 'manual')
         ORDER BY posted_at DESC
         LIMIT 60;`;

    const params = integrationId ? [workspaceId, integrationId] : [workspaceId];
    const postsRes = await sql(query, params);
    const posts = postsRes.rows;

    let matchedCount = 0;
    for (const p of posts) {
      const match = await matchPostToCatalog(workspaceId, {
        id: p.id,
        caption: p.caption,
        media_url: p.media_url,
        media_type: p.media_type,
        platform: p.platform,
      });
      if (match.matched) {
        matchedCount++;
      }
    }

    return { total: posts.length, matchedCount };
  } catch (err) {
    console.error("[post-product-matcher] autoMatchAllUnlinkedPosts error:", err);
    return { total: 0, matchedCount: 0 };
  }
}

/**
 * Manually link or unlink a post to a catalog item by workspace admin
 */
export async function manuallyLinkPostToProduct(
  workspaceId: string,
  postId: string,
  productId: string | null,
): Promise<{ ok: boolean; productName?: string | null }> {
  try {
    if (!productId) {
      const metadata = {
        matched_by: "manual",
        matched_at: new Date().toISOString(),
        matched: false,
        reason: "Manually unlinked by user",
      };
      await sql(
        `UPDATE public.social_posts
         SET linked_product_id = NULL,
             product_metadata = $1,
             updated_at = NOW()
         WHERE id = $2 AND workspace_id = $3;`,
        [JSON.stringify(metadata), postId, workspaceId],
      );
      return { ok: true, productName: null };
    }

    const prodRes = await sql(
      `SELECT name FROM public.catalog_items WHERE id = $1 AND workspace_id = $2;`,
      [productId, workspaceId],
    );
    const prodName = prodRes.rows[0]?.name || "Unknown Product";

    const metadata = {
      matched_by: "manual",
      matched_at: new Date().toISOString(),
      matched: true,
      product_name: prodName,
      confidence: 1.0,
      reason: "Manually linked by user",
    };

    await sql(
      `UPDATE public.social_posts
       SET linked_product_id = $1,
           product_metadata = $2,
           updated_at = NOW()
       WHERE id = $3 AND workspace_id = $4;`,
      [productId, JSON.stringify(metadata), postId, workspaceId],
    );

    return { ok: true, productName: prodName };
  } catch (err) {
    console.error("[post-product-matcher] manuallyLinkPostToProduct error:", err);
    return { ok: false };
  }
}
