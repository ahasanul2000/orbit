import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { AGENT_TOOLS, getToolDefs } from "@/lib/agent-tools";

type ChatMsg = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
  name?: string;
};

import { supabaseUrl, supabaseAnonKey } from "@/integrations/supabase/client.server";

function makeUserClient(token: string) {
  const url = process.env.SUPABASE_URL || supabaseUrl;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY || supabaseAnonKey;
  return createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}`, apikey: key } },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

async function trackUsage(
  token: string,
  workspaceId: string,
  promptTokens: number,
  completionTokens: number,
  model: string,
) {
  try {
    const supabase = makeUserClient(token);
    const total = promptTokens + completionTokens;
    if (total > 0) {
      await supabase.rpc("increment_usage", {
        _workspace_id: workspaceId,
        _metric: "ai_tokens",
        _delta: total,
        _metadata: { model, prompt_tokens: promptTokens, completion_tokens: completionTokens },
      });
    }
    await supabase.rpc("increment_usage", {
      _workspace_id: workspaceId,
      _metric: "monthly_messages",
      _delta: 1,
      _metadata: { model, kind: "ai_chat" },
    });
  } catch (err) {
    console.error("[chat] usage tracking failed", err);
  }
}

async function embedQuery(query: string): Promise<number[] | null> {
  const apiKey = process.env.OPENAI_API_KEY ?? process.env.LOVABLE_API_KEY;
  if (!apiKey) return null;
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/embeddings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model: "text-embedding-004", input: query.slice(0, 4000) }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data: { embedding: number[] }[] };
    return json.data?.[0]?.embedding ?? null;
  } catch {
    return null;
  }
}

async function retrieveContext(token: string, agentId: string, query: string): Promise<string | null> {
  const vec = await embedQuery(query);
  if (!vec) return null;
  try {
    const supabase = makeUserClient(token);
    const { data: rows, error } = await supabase.rpc("match_agent_knowledge", {
      _agent_id: agentId,
      _query: JSON.stringify(vec) as unknown as string,
      _limit: 5,
    });
    if (error || !rows?.length) return null;
    const passages = (rows as Array<{ content: string; similarity: number }>)
      .filter((r) => r.similarity > 0.35)
      .map((r, i) => `[${i + 1}] ${r.content}`)
      .join("\n\n");
    if (!passages) return null;
    return `You have access to the following knowledge base passages. Cite them by number when relevant. If the answer isn't in them, say so honestly.\n\n${passages}`;
  } catch (e) {
    console.error("[chat] retrieval failed", e);
    return null;
  }
}

async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: { token: string; workspaceId: string; agentId: string | null },
): Promise<string> {
  try {
    if (name === "get_current_time") {
      return JSON.stringify({ now_utc: new Date().toISOString() });
    }
    if (name === "search_knowledge") {
      const query = String(args.query ?? "");
      if (!ctx.agentId) return JSON.stringify({ error: "No agent linked" });
      const ctxText = await retrieveContext(ctx.token, ctx.agentId, query);
      return JSON.stringify({ result: ctxText ?? "No matching passages found." });
    }
    if (name === "list_contacts") {
      const query = String(args.query ?? "").trim();
      if (!query) return JSON.stringify({ contacts: [] });
      const supabase = makeUserClient(ctx.token);
      const pattern = `%${query.replace(/[%_]/g, "")}%`;
      const { data, error } = await supabase
        .from("contacts")
        .select("id, full_name, email, phone, lead_score")
        .eq("workspace_id", ctx.workspaceId)
        .or(`full_name.ilike.${pattern},email.ilike.${pattern},phone.ilike.${pattern}`)
        .limit(10);
      if (error) return JSON.stringify({ error: error.message });
      return JSON.stringify({ contacts: data ?? [] });
    }
    if (name === "create_task") {
      const supabase = makeUserClient(ctx.token);
      const priority = (["low", "medium", "high", "urgent"] as const).includes(
        args.priority as never,
      )
        ? (args.priority as "low" | "medium" | "high" | "urgent")
        : "medium";
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          workspace_id: ctx.workspaceId,
          title: String(args.title ?? "Untitled"),
          description: args.description ? String(args.description) : null,
          priority,
          status: "todo",
        })
        .select("id, title, status, priority")
        .single();
      if (error) return JSON.stringify({ error: error.message });
      return JSON.stringify({ task: data });
    }
    if (name === "web_search") {
      const query = String(args.query ?? "");
      const res = await fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&no_redirect=1`,
      );
      if (!res.ok) return JSON.stringify({ error: `search failed ${res.status}` });
      const json = (await res.json()) as {
        AbstractText?: string;
        AbstractURL?: string;
        Heading?: string;
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };
      const related = (json.RelatedTopics ?? [])
        .slice(0, 5)
        .map((t) => ({ text: t.Text, url: t.FirstURL }))
        .filter((t) => t.text);
      return JSON.stringify({
        heading: json.Heading,
        summary: json.AbstractText,
        source: json.AbstractURL,
        related,
      });
    }
    return JSON.stringify({ error: `Unknown tool: ${name}` });
  } catch (e) {
    return JSON.stringify({ error: e instanceof Error ? e.message : "tool failed" });
  }
}

async function callGateway(
  apiKey: string,
  model: string,
  temperature: number,
  messages: ChatMsg[],
  tools: ReturnType<typeof getToolDefs>,
  stream: boolean,
) {
  // Normalize model name: strip any "openai/" or "google/" prefix if present
  let openaiModel = model;
  if (model.startsWith("openai/")) openaiModel = model.slice(7);
  if (model.startsWith("google/")) openaiModel = model.slice(7);
  
  // Map experimental/future UI models to valid Gemini API models
  if (openaiModel.includes("gemini-2.5-pro")) openaiModel = "gemini-1.5-pro";
  if (openaiModel.includes("gemini-2.5-flash")) openaiModel = "gemini-1.5-flash";
  
  const body: Record<string, unknown> = {
    model: openaiModel,
    temperature,
    messages,
    stream,
  };
  if (tools.length) {
    body.tools = tools.map((t) => t.openai);
    body.tool_choice = "auto";
  }
  if (stream) body.stream_options = { include_usage: true };
  return fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });
}

async function handle(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY ?? process.env.LOVABLE_API_KEY;
  if (!apiKey) return new Response("Missing OPENAI_API_KEY", { status: 500 });

  let body: {
    model?: string;
    temperature?: number;
    messages?: ChatMsg[];
    workspaceId?: string;
    agentId?: string;
  };
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const messages: ChatMsg[] = Array.isArray(body.messages) ? [...body.messages] : [];
  if (!messages.length) return new Response("messages required", { status: 400 });

  const authHeader = request.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const workspaceId = body.workspaceId ?? "";
  const agentId = body.agentId ?? null;
  const canTrack = !!bearer && !!workspaceId && bearer.split(".").length === 3;

  // Look up agent tools
  let toolIds: string[] = [];
  if (agentId && bearer) {
    try {
      const supabase = makeUserClient(bearer);
      const { data: row } = await supabase
        .from("ai_agents")
        .select("tools")
        .eq("id", agentId)
        .maybeSingle();
      const raw = row?.tools;
      if (Array.isArray(raw)) toolIds = raw.filter((v): v is string => typeof v === "string");
    } catch {
      /* ignore */
    }
  }
  const enabledTools = getToolDefs(toolIds);
  const hasTools = enabledTools.length > 0 && !!bearer && !!workspaceId;

  // RAG injection when explicitly enabled but not exposed as a callable tool
  if (agentId && bearer && !toolIds.includes("search_knowledge")) {
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    if (lastUser?.content) {
      const ctx = await retrieveContext(bearer, agentId, String(lastUser.content));
      if (ctx) messages.unshift({ role: "system", content: ctx });
    }
  }

  const model = body.model || "google/gemini-2.5-flash";
  const temperature = typeof body.temperature === "number" ? body.temperature : 0.7;

  const encoder = new TextEncoder();

  // Path A: no tools → stream directly (original behaviour)
  if (!hasTools) {
    const upstream = await callGateway(apiKey, model, temperature, messages, [], true);
    if (!upstream.ok || !upstream.body) {
      const text = await upstream.text().catch(() => "");
      return new Response(text || "Upstream error", { status: upstream.status });
    }
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let promptTokens = 0;
    let completionTokens = 0;
    const stream = new ReadableStream({
      async pull(controller) {
        const { value, done } = await reader.read();
        if (done) {
          if (canTrack) await trackUsage(bearer, workspaceId, promptTokens, completionTokens, model);
          controller.close();
          return;
        }
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (payload === "[DONE]") {
            if (canTrack) await trackUsage(bearer, workspaceId, promptTokens, completionTokens, model);
            controller.close();
            return;
          }
          try {
            const json = JSON.parse(payload);
            const delta: string | undefined = json?.choices?.[0]?.delta?.content;
            if (delta) controller.enqueue(encoder.encode(delta));
            const usage = json?.usage;
            if (usage) {
              promptTokens = Number(usage.prompt_tokens ?? promptTokens) || promptTokens;
              completionTokens = Number(usage.completion_tokens ?? completionTokens) || completionTokens;
            }
          } catch {
            /* ignore partial */
          }
        }
      },
      async cancel() {
        if (canTrack) await trackUsage(bearer, workspaceId, promptTokens, completionTokens, model);
        reader.cancel().catch(() => {});
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  }

  // Path B: tools enabled → non-streaming loop, then stream final content as text chunks
  const stream = new ReadableStream({
    async start(controller) {
      let totalPrompt = 0;
      let totalCompletion = 0;
      try {
        const convo: ChatMsg[] = [...messages];
        for (let step = 0; step < 5; step++) {
          const res = await callGateway(apiKey, model, temperature, convo, enabledTools, false);
          if (!res.ok) {
            const text = await res.text().catch(() => "");
            controller.enqueue(encoder.encode(`\n⚠️ Upstream error: ${text || res.status}`));
            break;
          }
          const json = (await res.json()) as {
            choices?: Array<{
              message?: {
                role: string;
                content: string | null;
                tool_calls?: Array<{
                  id: string;
                  type: "function";
                  function: { name: string; arguments: string };
                }>;
              };
            }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number };
          };
          if (json.usage) {
            totalPrompt += Number(json.usage.prompt_tokens ?? 0);
            totalCompletion += Number(json.usage.completion_tokens ?? 0);
          }
          const msg = json.choices?.[0]?.message;
          if (!msg) break;

          if (msg.tool_calls && msg.tool_calls.length > 0) {
            // Notify UI which tool is being called (visible feedback)
            for (const call of msg.tool_calls) {
              const def = AGENT_TOOLS.find((t) => t.openai.function.name === call.function.name);
              controller.enqueue(
                encoder.encode(`\n🔧 _Using tool:_ **${def?.label ?? call.function.name}**\n`),
              );
            }
            // Push assistant with tool_calls to convo
            convo.push({
              role: "assistant",
              content: msg.content ?? "",
              tool_calls: msg.tool_calls,
            });
            // Execute all tool calls
            for (const call of msg.tool_calls) {
              let parsed: Record<string, unknown> = {};
              try {
                parsed = JSON.parse(call.function.arguments || "{}");
              } catch {
                /* ignore */
              }
              const result = await executeTool(call.function.name, parsed, {
                token: bearer,
                workspaceId,
                agentId,
              });
              convo.push({
                role: "tool",
                tool_call_id: call.id,
                name: call.function.name,
                content: result,
              });
            }
            continue; // loop again
          }

          // Final assistant message — stream content in small chunks for a live feel
          const content = msg.content ?? "";
          const chunkSize = 24;
          for (let i = 0; i < content.length; i += chunkSize) {
            controller.enqueue(encoder.encode(content.slice(i, i + chunkSize)));
          }
          break;
        }
      } catch (e) {
        controller.enqueue(
          encoder.encode(`\n⚠️ ${e instanceof Error ? e.message : "chat failed"}`),
        );
      } finally {
        if (canTrack) await trackUsage(bearer, workspaceId, totalPrompt, totalCompletion, model);
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

export const Route = createFileRoute("/api/ai/chat")({
  server: { handlers: { POST: ({ request }) => handle(request) } },
});
