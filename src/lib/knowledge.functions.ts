import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { ollamaEmbed } from "@/lib/ollama.server";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function embed(inputs: string[]): Promise<number[][]> {
  const maxRetries = 3;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await ollamaEmbed(inputs);
    } catch (err) {
      lastError = err;
      console.warn(`[knowledge] Ollama embedding attempt ${attempt}/${maxRetries} failed. Waiting before retry...`, err);
      if (attempt < maxRetries) {
        await sleep(attempt * 2000); // 2s, 4s wait
      }
    }
  }

  throw new Error(
    `Local Ollama embedding failed after ${maxRetries} attempts: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }. Local engine is busy or unavailable.`
  );
}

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
async function reindexSourceById(supabase: any, sourceId: string) {
  const { data: source, error: se } = await supabase
    .from("knowledge_sources")
    .select("id, workspace_id, content, url, kind")
    .eq("id", sourceId)
    .single();
  if (se || !source) throw new Error(se?.message ?? "Source not found");

  await supabase.from("knowledge_sources").update({ status: "indexing", error: null }).eq("id", sourceId);
  await supabase.from("knowledge_chunks").delete().eq("source_id", sourceId);

  let text = source.content ?? "";
  try {
    if (source.kind === "website" && source.url) {
      text = await fetchUrlContent(source.url);
      await supabase.from("knowledge_sources").update({ content: text.slice(0, 200000) }).eq("id", sourceId);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Fetch failed";
    await supabase.from("knowledge_sources").update({ status: "error", error: msg }).eq("id", sourceId);
    throw new Error(msg);
  }

  const chunks = chunkText(text);
  if (chunks.length === 0) {
    await supabase.from("knowledge_sources").update({
      status: "ready", chunk_count: 0, size_bytes: 0, updated_at: new Date().toISOString(),
    }).eq("id", sourceId);
    return { chunks: 0 };
  }

  const BATCH = 96;
  const vectors: number[][] = [];
  try {
    for (let i = 0; i < chunks.length; i += BATCH) {
      const v = await embed(chunks.slice(i, i + BATCH));
      vectors.push(...v);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Embedding failed";
    await supabase.from("knowledge_sources").update({ status: "error", error: msg }).eq("id", sourceId);
    throw new Error(msg);
  }

  const rows = chunks.map((content, ord) => ({
    workspace_id: source.workspace_id,
    source_id: sourceId,
    ord, content,
    embedding: JSON.stringify(vectors[ord]),
  }));
  const { error } = await supabase.from("knowledge_chunks").insert(rows);
  if (error) {
    await supabase.from("knowledge_sources").update({ status: "error", error: error.message }).eq("id", sourceId);
    throw new Error(error.message);
  }
  await supabase.from("knowledge_sources").update({
    status: "ready", chunk_count: chunks.length, size_bytes: text.length,
    updated_at: new Date().toISOString(), error: null,
  }).eq("id", sourceId);
  return { chunks: chunks.length };
}

export const listSources = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("knowledge_sources")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const createSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
    const { data: row, error } = await context.supabase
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
    try {
      await reindexSourceById(context.supabase, row.id);
    } catch (e) {
      console.error("[knowledge] index failed", e);
    }
    return row;
  });

export const reindexSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => reindexSourceById(context.supabase, data.id));

export const updateSourceContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    id: z.string().uuid(),
    title: z.string().min(1).max(200).optional(),
    content: z.string().max(200000).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const patch: { title?: string; content?: string } = {};
    if (data.title !== undefined) patch.title = data.title;
    if (data.content !== undefined) patch.content = data.content;
    const { error } = await context.supabase.from("knowledge_sources").update(patch).eq("id", data.id);
    if (error) throw new Error(error.message);
    if (data.content !== undefined) await reindexSourceById(context.supabase, data.id);
    return { ok: true };
  });

export const deleteSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("knowledge_sources").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const searchKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    workspaceId: z.string().uuid(),
    query: z.string().min(1).max(500),
    limit: z.number().int().min(1).max(20).optional(),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const [vec] = await embed([data.query]);
    const { data: rows, error } = await context.supabase.rpc("match_workspace_knowledge", {
      _workspace_id: data.workspaceId,
      _query: JSON.stringify(vec) as unknown as string,
      _limit: data.limit ?? 5,
    });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const getAgentSources = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({ agentId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("agent_knowledge_sources")
      .select("source_id")
      .eq("agent_id", data.agentId);
    if (error) throw new Error(error.message);
    return (rows ?? []).map((r: { source_id: string }) => r.source_id);
  });

export const setAgentSources = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => z.object({
    agentId: z.string().uuid(),
    sourceIds: z.array(z.string().uuid()),
  }).parse(i))
  .handler(async ({ data, context }) => {
    const { error: delErr } = await context.supabase
      .from("agent_knowledge_sources")
      .delete()
      .eq("agent_id", data.agentId);
    if (delErr) throw new Error(delErr.message);
    if (data.sourceIds.length) {
      const { error } = await context.supabase
        .from("agent_knowledge_sources")
        .insert(data.sourceIds.map((sid) => ({ agent_id: data.agentId, source_id: sid })));
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });
