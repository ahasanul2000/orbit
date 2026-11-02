import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

function chunkText(text: string, target = 1000, overlap = 120): string[] {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  const paras = clean.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  for (const p of paras) {
    if (cur && (cur.length + p.length + 2) > target) {
      chunks.push(cur);
      const tail = cur.slice(Math.max(0, cur.length - overlap));
      cur = tail + "\n\n" + p;
    } else {
      cur = cur ? cur + "\n\n" + p : p;
    }
  }
  if (cur) chunks.push(cur);
  const final: string[] = [];
  for (const c of chunks) {
    if (c.length <= target * 2) { final.push(c); continue; }
    for (let i = 0; i < c.length; i += target) final.push(c.slice(i, i + target));
  }
  return final.filter((c) => c.trim().length > 0);
}

async function fetchUrlContent(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": "Orbit-KB/1.0" }, redirect: "follow" });
  if (!res.ok) throw new Error(`Fetch failed ${res.status}`);
  const html = await res.text();
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/* eslint-disable @typescript-eslint/no-explicit-any */
// [KNOWLEDGE-UPLOAD · Ahasanul] Exported for the daily refresh of linked sources.
export async function reindexSourceById(orbit: any, sourceId: string) {
  const { data: source, error: se } = await orbit
    .from("knowledge_sources")
    .select("id, workspace_id, content, url, kind")
    .eq("id", sourceId)
    .single();
  if (se || !source) throw new Error(se?.message ?? "Source not found");

  await orbit.from("knowledge_sources").update({ status: "indexing", error: null }).eq("id", sourceId);
  await orbit.from("knowledge_chunks").delete().eq("source_id", sourceId);

  let text = source.content ?? "";
  try {
    if (source.kind === "website" && source.url) {
      // [KNOWLEDGE-UPLOAD · Ahasanul] Google Sheet/Doc/Drive and file links are read as files.
      // Imported here, not at the top: this file also loads in the browser.
      const { fetchKnowledgeUrl } = await import("@/features/knowledge-import/url.server");
      text = await fetchKnowledgeUrl(source.url, fetchUrlContent);
      await orbit.from("knowledge_sources").update({ content: text.slice(0, 200000) }).eq("id", sourceId);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Fetch failed";
    await orbit.from("knowledge_sources").update({ status: "error", error: msg }).eq("id", sourceId);
    throw new Error(msg);
  }

  // [KNOWLEDGE-IMAGES · Ahasanul] A photo's description is indexed under its tag,
  // which the AI writes to send it.
  if (source.kind === "image" && text.trim()) {
    const { photoTag } = await import("@/features/knowledge-images/types");
    text = `Photo to send: ${photoTag(source.id)}\n${text}`;
  }

  const chunks = chunkText(text);
  if (chunks.length === 0) {
    await orbit.from("knowledge_sources").update({
      status: "ready", chunk_count: 0, size_bytes: 0, updated_at: new Date().toISOString(),
    }).eq("id", sourceId);
    return { chunks: 0 };
  }

  // Loaded here so this exported function doesn't pull server code into the browser.
  const { generateEmbeddings } = await import("@/lib/embedding.server");
  const BATCH = 96;
  const vectors: number[][] = [];
  try {
    for (let i = 0; i < chunks.length; i += BATCH) {
      const v = await generateEmbeddings(chunks.slice(i, i + BATCH));
      vectors.push(...v);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Embedding failed";
    await orbit.from("knowledge_sources").update({ status: "error", error: msg }).eq("id", sourceId);
    throw new Error(msg);
  }

  const rows = chunks.map((content, ord) => ({
    workspace_id: source.workspace_id,
    source_id: sourceId,
    ord, content,
    embedding: JSON.stringify(vectors[ord]),
  }));
  const { error } = await orbit.from("knowledge_chunks").insert(rows);
  if (error) {
    await orbit.from("knowledge_sources").update({ status: "error", error: error.message }).eq("id", sourceId);
    throw new Error(error.message);
  }
  await orbit.from("knowledge_sources").update({
    status: "ready", chunk_count: chunks.length, size_bytes: text.length,
    updated_at: new Date().toISOString(), error: null,
  }).eq("id", sourceId);
  return { chunks: chunks.length };
}

export const listSources = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "knowledge", "ai_agent");
    const { data: rows, error } = await context.orbit
      .from("knowledge_sources")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const createSource = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z.object({
      workspaceId: z.string().uuid(),
      title: z.string().min(1).max(200),
      kind: z.enum(["text", "website", "faq", "document"]),
      url: z.string().url().nullable().optional(),
      content: z.string().max(200000).nullable().optional(),
    }).parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "knowledge");
    const { data: row, error } = await context.orbit
      .from("knowledge_sources")
      .insert({
        workspace_id: data.workspaceId,
        title: data.title,
        kind: data.kind,
        url: data.url ?? null,
        content: data.content ?? null,
        status: "pending",
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    // [KNOWLEDGE-UPLOAD · Ahasanul] On for the workspace's agents straight away (can be switched off per agent).
    const { linkSourceToAgents } = await import("@/features/knowledge-import/link.server");
    await linkSourceToAgents(data.workspaceId, row.id);
    try {
      await reindexSourceById(context.orbit, row.id);
    } catch (e) {
      console.error("[knowledge] index failed", e);
    }
    return row;
  });

export const reindexSource = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("knowledge_sources", data.id);
    await access.requireAccess(context.userId, owner.workspaceId, "knowledge");
    return reindexSourceById(context.orbit, data.id);
  });

export const updateSourceContent = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({
    id: z.string().uuid(),
    title: z.string().min(1).max(200).optional(),
    url: z.string().url().optional(), // [KNOWLEDGE-TABLE · Ahasanul]
    content: z.string().max(200000).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("knowledge_sources", data.id);
    await access.requireAccess(context.userId, owner.workspaceId, "knowledge");
    const patch: { title?: string; url?: string; content?: string } = {};
    if (data.title !== undefined) patch.title = data.title;
    // [KNOWLEDGE-TABLE · Ahasanul] Only a link's URL can change: a photo's url is its file.
    if (data.url !== undefined) {
      const { data: row, error: readError } = await context.orbit
        .from("knowledge_sources")
        .select("kind")
        .eq("id", data.id)
        .single();
      if (readError || !row) throw new Error(readError?.message ?? "Source not found");
      if (row.kind !== "website") throw new Error("Only a link's URL can be changed.");
      patch.url = data.url;
    }
    if (data.content !== undefined) patch.content = data.content;
    const { error } = await context.orbit.from("knowledge_sources").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    if (data.content !== undefined || data.url !== undefined) {
      await reindexSourceById(context.orbit, data.id);
    }
    return { ok: true };
  });

export const deleteSource = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("knowledge_sources", data.id);
    await access.requireAccess(context.userId, owner.workspaceId, "knowledge");
    // [KNOWLEDGE-IMAGES · Ahasanul] A photo's file goes with it.
    const { data: source } = await context.orbit
      .from("knowledge_sources")
      .select("workspace_id, kind, url")
      .eq("id", data.id)
      .maybeSingle();
    const { error } = await context.orbit.from("knowledge_sources").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    if (source?.kind === "image" && source.url) {
      const { deleteKnowledgeImage } = await import("@/features/knowledge-images/storage.server");
      await deleteKnowledgeImage(source.workspace_id, source.url);
    }
    return { ok: true };
  });

export const searchKnowledge = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({
    workspaceId: z.string().uuid(),
    query: z.string().min(1).max(500),
    limit: z.number().int().min(1).max(20).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "knowledge", "ai_agent");
    const { searchChunks } = await import("@/lib/embedding.server");
    return searchChunks({
      orbit: context.orbit,
      workspaceId: data.workspaceId,
      query: data.query,
      limit: data.limit ?? 5,
    });
  });

export const getAgentSources = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ agentId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("ai_agents", data.agentId);
    await access.requireAccess(context.userId, owner.workspaceId, "ai_agent", "knowledge");
    const { data: rows, error } = await context.orbit
      .from("agent_knowledge_sources")
      .select("source_id")
      .eq("agent_id", data.agentId);
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r: { source_id: string }) => r.source_id);
  });

export const setAgentSources = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({
    agentId: z.string().uuid(),
    sourceIds: z.array(z.string().uuid()),
  }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("ai_agents", data.agentId);
    await access.requireAccess(context.userId, owner.workspaceId, "ai_agent");
    const { error: delErr } = await context.orbit
      .from("agent_knowledge_sources")
      .delete()
      .eq("agent_id", data.agentId);
    if (delErr) throw new Error(delErr.message);
    if (data.sourceIds.length) {
      const { error } = await context.orbit
        .from("agent_knowledge_sources")
        .insert(data.sourceIds.map((sid) => ({ agent_id: data.agentId, source_id: sid })));
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });
