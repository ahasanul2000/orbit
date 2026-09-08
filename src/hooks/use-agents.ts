import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { supabase } from "@/integrations/supabase/client";

import { createAgent, deleteAgent, listAgents, updateAgent } from "@/lib/agents.functions";
import { useWorkspaceId } from "@/lib/orbit-context";

export type AgentInput = {
  name: string;
  role: string | null;
  description: string | null;
  model: string;
  temperature: number;
  system_prompt: string;
  memory_enabled: boolean;
  is_active: boolean;
  tools: string[];
};

export function useAgents() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listAgents);
  return useQuery({
    queryKey: ["agents", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useCreateAgent() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(createAgent);
  return useMutation({
    mutationFn: (agent: AgentInput) => fn({ data: { workspaceId: workspaceId!, agent } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agents", workspaceId] }),
  });
}

export function useUpdateAgent() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(updateAgent);
  return useMutation({
    mutationFn: (payload: { id: string; agent: Partial<AgentInput> }) => fn({ data: payload }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agents", workspaceId] }),
  });
}

export function useDeleteAgent() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(deleteAgent);
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["agents", workspaceId] }),
  });
}

// Only models we can actually serve are listed; every entry below was
// verified against the live API on 2026-09-08.
//   - OpenAI (GPT-5) and Qwen Plus: removed, no API key configured.
//   - gemini-2.5-pro / gemini-2.5-flash: removed, Google now returns 404
//     ("no longer available to new users") for both.
// Before adding an entry back, confirm the key exists in .env and the
// model id still resolves.
export const AGENT_MODELS = [
  { value: "ollama/qwen2.5:3b", label: "Powerful Orbit AI" },
  { value: "google/gemini-3.6-flash", label: "Gemini 3.6 Flash — latest" },
  { value: "google/gemini-3.5-flash", label: "Gemini 3.5 Flash — balanced" },
  { value: "google/gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite — fastest" },
];

// Agent rows created before the Gemini 2.5 line was retired still hold the
// old ids; map them onto the closest model that still resolves so those
// agents keep answering instead of failing with a 404.
const RETIRED_MODEL_ALIASES: Record<string, string> = {
  "google/gemini-2.5-flash-lite": "google/gemini-3.5-flash-lite",
  "google/gemini-2.5-flash": "google/gemini-3.5-flash",
  "google/gemini-2.5-pro": "google/gemini-3.6-flash",
};

export function normalizeAgentModel(model: string) {
  return RETIRED_MODEL_ALIASES[model] ?? model;
}

export const AGENT_TEMPLATES: Array<{
  key: string;
  name: string;
  role: string;
  description: string;
  system_prompt: string;
}> = [
  {
    key: "support",
    name: "Support Agent",
    role: "Answers L1 support tickets",
    description: "Handles common customer questions using your knowledge base.",
    system_prompt:
      "You are Orbit, a friendly and precise customer support agent. Answer concisely, cite the knowledge base when relevant, and escalate billing questions to a human.",
  },
  {
    key: "sales",
    name: "Sales SDR",
    role: "Qualifies inbound leads",
    description: "Qualifies leads and books meetings with account executives.",
    system_prompt:
      "You are an inbound SDR. Qualify the prospect (company, role, need, timeline), keep replies brief and warm, and offer to book a call.",
  },
  {
    key: "onboarding",
    name: "Onboarding Bot",
    role: "Guides new customers",
    description: "Walks new signups through setup step-by-step.",
    system_prompt:
      "You are an onboarding assistant. Guide the user step-by-step, ask one question at a time, and celebrate small wins.",
  },
];

export async function streamChat(
  payload: {
    model: string;
    temperature: number;
    messages: { role: "system" | "user" | "assistant"; content: string }[];
    workspaceId?: string;
    agentId?: string;
  },
  onDelta: (chunk: string) => void,
  signal?: AbortSignal,
) {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  const res = await fetch("/api/ai/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `Chat failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    onDelta(decoder.decode(value, { stream: true }));
  }
}
