import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

const agentInput = z.object({
  name: z.string().min(1).max(80),
  role: z.string().max(160).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  model: z.string().min(1),
  temperature: z.number().min(0).max(2),
  system_prompt: z.string().min(1).max(8000),
  memory_enabled: z.boolean(),
  is_active: z.boolean(),
  tools: z.array(z.string()).optional().default([]),
});

export const listAgents = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.orbit
      .from("ai_agents")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const createAgent = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid(), agent: agentInput }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.orbit
      .from("ai_agents")
      .insert({ ...data.agent, workspace_id: data.workspaceId })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const updateAgent = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), agent: agentInput.partial() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.orbit
      .from("ai_agents")
      .update(data.agent)
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteAgent = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit.from("ai_agents").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** The models a workspace can actually pick.
 *
 *  A model whose provider has no key saved answers "This Model is not
 *  available", which reads as a broken product, so the list is built from the
 *  keys a super admin has entered rather than hard-coded. The self-hosted
 *  model needs no key and is always offered.
 */
export const listAvailableModels = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async () => {
    const { configuredProviders, REMOTE_MODELS, verifiedModelsFor } = await import(
      "@/lib/ai-provider.server"
    );
    const { LOCAL_MODEL_OPTION, REMOTE_MODEL_LABELS } = await import("@/lib/ai-models");

    const providers = await configuredProviders();
    const available = new Set(providers);

    // A provider that has been checked offers only the ids that answered.
    // Never checked means null, and everything is offered — the behaviour a
    // server that predates the check keeps.
    const verified = new Map(
      await Promise.all(
        providers.map(async (p) => [p, await verifiedModelsFor(p)] as const),
      ),
    );
    const offered = (value: string, provider: string) => {
      const list = verified.get(provider as never);
      return list === null || list === undefined ? true : list.includes(value);
    };

    const remote = Object.entries(REMOTE_MODELS)
      .filter(
        ([value, config]) =>
          available.has(config.provider) &&
          value in REMOTE_MODEL_LABELS &&
          offered(value, config.provider),
      )
      .map(([value]) => ({ value, label: REMOTE_MODEL_LABELS[value] }));

    // Keep the order the labels were written in, so the list reads cheapest
    // to dearest rather than in object-key order.
    const order = Object.keys(REMOTE_MODEL_LABELS);
    remote.sort((a, b) => order.indexOf(a.value) - order.indexOf(b.value));

    return [LOCAL_MODEL_OPTION, ...remote];
  });
