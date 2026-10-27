// [AI-POSTS · Ahasanul] What AI Posts knows about the business before it
// writes, so "a post for my business" still gets a post about what the
// business really sells, in the Page's own voice:
//  - the Facebook Page's profile (name, category, about, phone, address,
//    website), the same one chat replies read;
//  - the Page's latest posts: their topics and tone;
//  - the active products in Inventory;
//  - the Knowledge Base, trimmed to fit.
// Any part that can't be read is left out; the post is still written.

import { sql } from "@/lib/db.server";
import { graphGet } from "@/lib/meta.server";
import { pageInfo } from "@/features/human-touch/human-touch.server";

import { targetsFor } from "./targets.server";

const KNOWLEDGE_BUDGET = 6000;
const PER_SOURCE_LIMIT = 1500;
const PRODUCTS = 30;
const RECENT_POSTS = 8;
const POST_CHARS = 300;
/** The latest posts change slowly; asking Meta once an hour is plenty. */
const POSTS_TTL = 60 * 60_000;

const postsCache = new Map<string, { texts: string[]; at: number }>();

const oneLine = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);

/** The Page's own words in its latest posts (not "X updated their cover photo"). */
async function recentPostTexts(pageId: string, token: string): Promise<string[]> {
  const hit = postsCache.get(pageId);
  if (hit && Date.now() - hit.at < POSTS_TTL) return hit.texts;
  let texts: string[] = [];
  try {
    const r = await graphGet(
      `/${encodeURIComponent(pageId)}/posts?fields=message&limit=${RECENT_POSTS * 2}`,
      token,
    );
    const data = (r.ok ? r.body?.data : null) as { message?: string }[] | null;
    texts = (data ?? [])
      .map((p) => oneLine(p.message ?? "", POST_CHARS))
      .filter(Boolean)
      .slice(0, RECENT_POSTS);
  } catch {
    texts = [];
  }
  postsCache.set(pageId, { texts, at: Date.now() });
  return texts;
}

async function pageSection(workspaceId: string): Promise<string[]> {
  const [first] = await targetsFor(workspaceId, []);
  const target = first?.target;
  if (!target?.page_token) return [];
  const [page, posts] = await Promise.all([
    pageInfo({
      provider: "messenger",
      creds: { access_token: target.page_token, page_id: target.page_id },
    }),
    recentPostTexts(target.page_id, target.page_token),
  ]);
  const parts: string[] = [];
  if (page) {
    const facts = [
      `Facebook Page: ${page.name}`,
      page.category && `Category: ${page.category}`,
      page.about && `About: ${page.about}`,
      page.phone && `Phone: ${page.phone}`,
      page.address && `Address: ${page.address}`,
      page.website && `Website: ${page.website}`,
    ].filter(Boolean);
    parts.push(facts.join("\n"));
  }
  if (posts.length) {
    parts.push(
      `## The Page's latest posts (its topics and voice)\n${posts.map((p) => `- ${p}`).join("\n")}`,
    );
  }
  return parts;
}

async function productSection(workspaceId: string): Promise<string[]> {
  const { rows } = await sql<{ name: string; price: string | null; currency: string | null }>(
    `select name, price::text, currency from public.catalog_items
      where workspace_id = $1 and status = 'active' order by updated_at desc limit $2`,
    [workspaceId, PRODUCTS],
  );
  if (!rows.length) return [];
  const lines = rows.map(
    (r) => `- ${r.name}${r.price ? ` — ${r.price} ${r.currency ?? "BDT"}` : ""}`,
  );
  return [`## Products in stock\n${lines.join("\n")}`];
}

async function knowledgeSection(workspaceId: string): Promise<string[]> {
  const { rows } = await sql<{ title: string; content: string | null }>(
    `select title, content from public.knowledge_sources
      where workspace_id = $1 and status = 'ready' and coalesce(content, '') <> ''
      order by updated_at desc limit 20`,
    [workspaceId],
  );
  const parts: string[] = [];
  let used = 0;
  for (const s of rows) {
    if (used >= KNOWLEDGE_BUDGET) break;
    const piece = `## ${s.title}\n${oneLine(s.content ?? "", PER_SOURCE_LIMIT)}`;
    parts.push(piece.slice(0, KNOWLEDGE_BUDGET - used));
    used += piece.length;
  }
  return parts;
}

/** Everything AI Posts knows about the business, as plain text. Plain text
 *  rather than a search: a post needs the gist of the business (what it
 *  sells, its offers, its tone), not the answer to one question. */
export async function businessProfile(workspaceId: string): Promise<string> {
  const safe = (p: Promise<string[]>) => p.catch(() => [] as string[]);
  const [{ rows: ws }, page, products, knowledge] = await Promise.all([
    sql<{ name: string }>(`select name from public.workspaces where id = $1`, [workspaceId]),
    safe(pageSection(workspaceId)),
    safe(productSection(workspaceId)),
    safe(knowledgeSection(workspaceId)),
  ]);
  // Orbit names a new workspace "<person>'s Workspace": that says nothing about
  // the business (the AI took "Rahim's Workspace" for a coworking space).
  const wsName = ws[0]?.name?.trim() ?? "";
  const name = wsName && !/['’]s workspace$/i.test(wsName) ? [`Business name: ${wsName}`] : [];
  return [...name, ...page, ...products, ...knowledge].join("\n\n");
}
