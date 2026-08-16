// Server-only agent runner: single-turn LLM call with tool loop.
// Used by inbound webhook auto-reply. Not imported by client code.

import { AGENT_TOOLS, getToolDefs, type AgentToolDef } from "@/lib/agent-tools";

type Msg = {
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

export type AgentRunResult = {
  content: string;
  escalate: boolean;
  escalate_reason: string | null;
  toolsUsed: string[];
};

type ExecuteCtx = {
  workspaceId: string;
  agentId: string | null;
  // supabase admin client (already imported by caller) — passed in to avoid re-import
  supabase: {
    from: (table: string) => any;
    rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  };
  onEscalate: (reason: string) => void;
};

async function embedQuery(query: string, apiKey: string): Promise<number[] | null> {
  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/embeddings", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey },
      body: JSON.stringify({ model: "openai/text-embedding-3-small", input: query.slice(0, 4000) }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data: { embedding: number[] }[] };
    return json.data?.[0]?.embedding ?? null;
  } catch {
    return null;
  }
}

async function retrieveKnowledge(
  supabase: ExecuteCtx["supabase"],
  agentId: string,
  query: string,
  apiKey: string,
): Promise<string | null> {
  const vec = await embedQuery(query, apiKey);
  if (!vec) return null;
  const { data: rows, error } = await supabase.rpc("match_agent_knowledge", {
    _agent_id: agentId,
    _query: JSON.stringify(vec),
    _limit: 5,
  });
  if (error || !Array.isArray(rows) || rows.length === 0) return null;
  const passages = (rows as Array<{ content: string; similarity: number }>)
    .filter((r) => r.similarity > 0.35)
    .map((r, i) => `[${i + 1}] ${r.content}`)
    .join("\n\n");
  return passages || null;
}

async function executeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ExecuteCtx,
  apiKey: string,
): Promise<string> {
  try {
    if (name === "get_current_time") {
      return JSON.stringify({ now_utc: new Date().toISOString() });
    }
    if (name === "escalate_to_human") {
      const reason = String(args.reason ?? "user requested human");
      ctx.onEscalate(reason);
      return JSON.stringify({ ok: true, message: "Handoff triggered. Stop replying and let a human take over." });
    }
    if (name === "search_knowledge") {
      if (!ctx.agentId) return JSON.stringify({ error: "no agent" });
      const passages = await retrieveKnowledge(ctx.supabase, ctx.agentId, String(args.query ?? ""), apiKey);
      return JSON.stringify({ result: passages ?? "No matching passages." });
    }
    if (name === "list_contacts") {
      const query = String(args.query ?? "").trim();
      if (!query) return JSON.stringify({ contacts: [] });
      const pattern = `%${query.replace(/[%_]/g, "")}%`;
      const { data, error } = await ctx.supabase
        .from("contacts")
        .select("id, full_name, email, phone")
        .eq("workspace_id", ctx.workspaceId)
        .or(`full_name.ilike.${pattern},email.ilike.${pattern},phone.ilike.${pattern}`)
        .limit(10);
      if (error) return JSON.stringify({ error: String(error) });
      return JSON.stringify({ contacts: data ?? [] });
    }
    if (name === "create_task") {
      const priority = (["low", "medium", "high", "urgent"] as const).includes(args.priority as never)
        ? (args.priority as string)
        : "medium";
      const { data, error } = await ctx.supabase
        .from("tasks")
        .insert({
          workspace_id: ctx.workspaceId,
          title: String(args.title ?? "Untitled"),
          description: args.description ? String(args.description) : null,
          priority,
          status: "todo",
        })
        .select("id, title")
        .single();
      if (error) return JSON.stringify({ error: String(error) });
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
        RelatedTopics?: Array<{ Text?: string; FirstURL?: string }>;
      };
      const related = (json.RelatedTopics ?? [])
        .slice(0, 5)
        .map((t) => ({ text: t.Text, url: t.FirstURL }))
        .filter((t) => t.text);
      return JSON.stringify({ summary: json.AbstractText, source: json.AbstractURL, related });
    }
    return JSON.stringify({ error: `unknown tool ${name}` });
  } catch (e) {
    return JSON.stringify({ error: e instanceof Error ? e.message : "tool failed" });
  }
}

async function callGeminiDirect(
  apiKey: string,
  systemPrompt: string,
  userText: string,
  history: Array<{ role: "user" | "assistant"; content: string }> = []
): Promise<string | null> {
  try {
    const contents = [
      ...history.map((h) => ({
        role: h.role === "assistant" ? "model" : "user",
        parts: [{ text: h.content }],
      })),
      { role: "user", parts: [{ text: userText }] },
    ];
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
        }),
      }
    );
    if (!res.ok) {
      console.error("Gemini direct API error:", res.status, await res.text());
      return null;
    }
    const json = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };
    return json.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  } catch (err) {
    console.error("Gemini direct fetch exception:", err);
    return null;
  }
}

export async function runAgentTurn(params: {

  model: string;
  temperature: number;
  systemPrompt: string;
  userText: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  toolIds: string[];
  workspaceId: string;
  agentId: string;
  supabase: ExecuteCtx["supabase"];
}): Promise<AgentRunResult> {
  let apiKey =
    process.env.OPENAI_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.OPENROUTER_API_KEY ||
    process.env.LOVABLE_API_KEY;

  if (!apiKey || apiKey.startsWith("AQ.")) {
    try {
      const { data: dbSettings } = await params.supabase
        .from("platform_settings")
        .select("key, value")
        .in("key", ["ai_api_key", "openai_api_key", "gemini_api_key", "lovable_api_key"]);
      const map = new Map((dbSettings ?? []).map((r: any) => [r.key, (r.value as any)?.value]));
      const dbKey =
        map.get("ai_api_key") ||
        map.get("openai_api_key") ||
        map.get("gemini_api_key") ||
        map.get("lovable_api_key");
      if (dbKey && typeof dbKey === "string" && dbKey.trim()) {
        apiKey = dbKey.trim();
      }
    } catch {
      /* ignore DB lookup error */
    }
  }

  if (!apiKey) return { content: "", escalate: false, escalate_reason: null, toolsUsed: [] };


  const enabledTools: AgentToolDef[] = getToolDefs(params.toolIds);
  const toolsUsed: string[] = [];
  let escalate = false;
  let escalateReason: string | null = null;

  const ctx: ExecuteCtx = {
    workspaceId: params.workspaceId,
    agentId: params.agentId,
    supabase: params.supabase,
    onEscalate: (reason) => {
      escalate = true;
      escalateReason = reason;
    },
  };

  const convo: Msg[] = [
    { role: "system", content: params.systemPrompt || "You are a helpful assistant." },
    ...(params.history ?? []).map((h) => ({ role: h.role, content: h.content })),
    { role: "user", content: params.userText },
  ];

  // Implicit RAG when no search_knowledge tool is enabled
  if (!params.toolIds.includes("search_knowledge")) {
    const passages = await retrieveKnowledge(params.supabase, params.agentId, params.userText, apiKey);
    if (passages) {
      convo.unshift({
        role: "system",
        content: `Relevant knowledge base passages:\n\n${passages}`,
      });
    }
  }

  if (apiKey.startsWith("AQ.")) {
    const geminiReply = await callGeminiDirect(apiKey, params.systemPrompt, params.userText, params.history);
    if (geminiReply) {
      return {
        content: geminiReply,
        escalate,
        escalate_reason: escalateReason,
        toolsUsed,
      };
    }
  }

  for (let step = 0; step < 4; step++) {
    const body: Record<string, unknown> = {
      model: params.model,
      temperature: params.temperature,
      messages: convo,
    };
    if (enabledTools.length) {
      body.tools = enabledTools.map((t) => t.openai);
      body.tool_choice = "auto";
    }

    const isDirectOpenAi = apiKey.startsWith("sk-");
    const endpoint = isDirectOpenAi
      ? "https://api.openai.com/v1/chat/completions"
      : "https://ai.gateway.lovable.dev/v1/chat/completions";

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (isDirectOpenAi) {
      headers["Authorization"] = `Bearer ${apiKey}`;
      body.model = "gpt-4o-mini"; // Use gpt-4o-mini for direct OpenAI calls
    } else {
      headers["Lovable-API-Key"] = apiKey;
      headers["X-Lovable-AIG-SDK"] = "fetch";
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) break;



    const json = (await res.json()) as {
      choices?: Array<{
        message?: {
          content: string | null;
          tool_calls?: Array<{
            id: string;
            type: "function";
            function: { name: string; arguments: string };
          }>;
        };
      }>;
    };
    const msg = json.choices?.[0]?.message;
    if (!msg) break;

    if (msg.tool_calls && msg.tool_calls.length > 0) {
      convo.push({ role: "assistant", content: msg.content ?? "", tool_calls: msg.tool_calls });
      for (const call of msg.tool_calls) {
        const def = AGENT_TOOLS.find((t) => t.openai.function.name === call.function.name);
        if (def) toolsUsed.push(def.id);
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(call.function.arguments || "{}");
        } catch {
          /* ignore */
        }
        const result = await executeTool(call.function.name, parsed, ctx, apiKey);
        convo.push({
          role: "tool",
          tool_call_id: call.id,
          name: call.function.name,
          content: result,
        });
      }
      continue;
    }

    return {
      content: msg.content ?? "",
      escalate,
      escalate_reason: escalateReason,
      toolsUsed,
    };
  }

  return { content: "", escalate, escalate_reason: escalateReason, toolsUsed };
}

export function isWithinBusinessHours(bh: unknown): boolean {
  if (!bh || typeof bh !== "object") return true;
  const b = bh as {
    always?: boolean;
    tz?: string;
    days?: Record<string, { start: string; end: string } | null>;
  };
  if (b.always) return true;
  if (!b.days) return true;
  const tz = b.tz || "UTC";
  const now = new Date();
  // Get parts in the given timezone
  let hour = 0;
  let minute = 0;
  let weekday = "mon";
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    for (const p of fmt.formatToParts(now)) {
      if (p.type === "weekday") weekday = p.value.toLowerCase().slice(0, 3);
      if (p.type === "hour") hour = Number(p.value);
      if (p.type === "minute") minute = Number(p.value);
    }
  } catch {
    /* fallback UTC */
  }
  const dayRule = b.days[weekday];
  if (!dayRule) return false;
  const [sH, sM] = dayRule.start.split(":").map(Number);
  const [eH, eM] = dayRule.end.split(":").map(Number);
  const curr = hour * 60 + minute;
  const start = sH * 60 + sM;
  const end = eH * 60 + eM;
  return curr >= start && curr < end;
}

export function matchHandoffKeyword(text: string, keywords: string[]): string | null {
  if (!keywords?.length) return null;
  const t = text.toLowerCase();
  for (const kw of keywords) {
    const k = kw.trim().toLowerCase();
    if (k && t.includes(k)) return kw;
  }
  return null;
}
