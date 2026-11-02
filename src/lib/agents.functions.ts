import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import { MAX_PROMPT_LENGTH } from "@/features/agent-defaults/types"; // [AGENT-DEFAULTS · Ahasanul]

const agentInput = z.object({
  name: z.string().min(1).max(80),
  role: z.string().max(160).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  model: z.string().min(1),
  temperature: z.number().min(0).max(2),
  system_prompt: z.string().min(1).max(MAX_PROMPT_LENGTH), // [AGENT-DEFAULTS · Ahasanul]
  memory_enabled: z.boolean(),
  is_active: z.boolean(),
  tools: z.array(z.string()).optional().default([]),
});

export const listAgents = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "ai_agent", "common_replies");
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
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "ai_agent");
    const { data: row, error } = await context.orbit
      .from("ai_agents")
      .insert({ ...data.agent, workspace_id: data.workspaceId })
      .select()
      .single();
    if (error) throw new Error(error.message);
    // [AGENT-DEFAULTS · Ahasanul] A workspace's first new agent also brings
    // the default common replies (once per workspace). Never fails creation.
    const { addDefaultRepliesOnce } = await import("@/features/agent-defaults/defaults.server");
    await addDefaultRepliesOnce(data.workspaceId, context.userId);
    return row;
  });

export const updateAgent = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid(), agent: agentInput.partial() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("ai_agents", data.id);
    await access.requireAccess(context.userId, owner.workspaceId, "ai_agent");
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
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("ai_agents", data.id);
    await access.requireAccess(context.userId, owner.workspaceId, "ai_agent");
    const { error } = await context.orbit.from("ai_agents").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** [MODEL-BRANDS · Ahasanul] What a workspace can set an agent to: the free
 *  self-hosted model, plus each brand that can answer right now, through its
 *  provider's own key or through OpenRouter. A brand whose provider is
 *  switched off in Settings is not offered. */
export const listAvailableModels = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  // [BYOK · Ahasanul] With a workspace, the list follows its AI source: on its
  // own keys, only the brands those keys cover.
  .inputValidator((i) =>
    z.object({ workspaceId: z.string().uuid().optional() }).optional().parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    if (data?.workspaceId) await access.requireAccess(context.userId, data.workspaceId);
    const { availableBrands, ownBrands, BRAND_PREFIX } = await import("@/lib/ai-provider.server");
    const { LOCAL_MODEL_OPTION, BRAND_OPTIONS } = await import("@/lib/ai-models");

    let brandList = await availableBrands();
    if (data?.workspaceId) {
      const { getAiAccess } = await import("@/features/byok/access.server");
      const access = await getAiAccess(data.workspaceId);
      if (access.effective === "own") {
        const { ownCredentials } = await import("@/features/byok/keys.server");
        brandList = ownBrands(await ownCredentials(data.workspaceId).catch(() => ({})));
      }
    }
    const brands = new Set(brandList.map((b) => `${BRAND_PREFIX}${b}`));
    return [LOCAL_MODEL_OPTION, ...BRAND_OPTIONS.filter((o) => brands.has(o.value))];
  });
