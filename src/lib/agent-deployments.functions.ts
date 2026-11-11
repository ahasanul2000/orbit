import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import type { OrbitClient } from "@/integrations/orbit/client.server";
import type { Database, Json } from "@/integrations/orbit/types";

type DeploymentInsert = Database["public"]["Tables"]["agent_deployments"]["Insert"];

const deploymentInput = z.object({
  agent_id: z.string().uuid(),
  integration_id: z.string().uuid(),
  is_enabled: z.boolean(),
  business_hours: z.record(z.string(), z.unknown()).default({ always: true, tz: "UTC" }),
  handoff_keywords: z.array(z.string().min(1).max(60)).max(20).default([]),
  handoff_message: z.string().min(1).max(500),
  out_of_hours_message: z.string().min(1).max(500),
});

export const WEBCHAT_CHAT_AGENT_KEYS = ["support", "customer", "billing"] as const;
const webChatChatAgentKey = z.enum(WEBCHAT_CHAT_AGENT_KEYS);
const webChatChatAgentConfigurationInput = z.object({
  integrationId: z.string().uuid(),
  agentId: z.string().uuid(),
  chatAgents: z
    .array(
      z.object({
        agentKey: webChatChatAgentKey,
        instructions: z.string().trim().min(1).max(4000),
      }),
    )
    .min(1)
    .max(3)
    .superRefine((chatAgents, context) => {
      if (new Set(chatAgents.map((agent) => agent.agentKey)).size !== chatAgents.length) {
        context.addIssue({ code: "custom", message: "Duplicate Chat Agent selection" });
      }
    }),
  business_hours: z.record(z.string(), z.unknown()).default({ always: true, tz: "UTC" }),
  handoff_keywords: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  handoff_message: z.string().trim().min(1).max(500),
  out_of_hours_message: z.string().trim().min(1).max(500),
});

const WEBCHAT_CHAT_AGENT_DEFINITIONS = [
  {
    agentKey: "support" as const,
    name: "Support Agent",
    description: "Product help, setup guidance, and troubleshooting.",
  },
  {
    agentKey: "customer" as const,
    name: "Customer Agent",
    description: "General questions, service guidance, and customer care.",
  },
  {
    agentKey: "billing" as const,
    name: "Billing Agent",
    description: "Plans, invoices, payments, refunds, and billing policies.",
  },
] as const;

async function assertWorkspaceAdmin(
  orbit: OrbitClient<Database>,
  workspaceId: string,
  userId: string,
) {
  const { data, error } = await orbit
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (
    (!data || !["owner", "admin"].includes(String(data.role))) &&
    // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
    !(await (await import("@/features/users/access.server")).isPlatformAdmin(userId))
  ) {
    throw new Error("Only workspace owners and admins can manage channel deployments");
  }
}

export const listDeployments = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId);
    const { data: rows, error } = await context.orbit
      .from("agent_deployments")
      .select("*")
      .eq("workspace_id", data.workspaceId);
    if (error) throw new Error(error.message);
    return rows ?? [];
  });

export const listIntegrationsForDeployment = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const member = await access.requireAccess(context.userId, data.workspaceId);
    const { data: rows, error } = await context.orbit
      .from("integrations")
      .select("id, provider, external_account_id, metadata, status")
      .eq("workspace_id", data.workspaceId)
      .in("provider", ["whatsapp", "messenger", "instagram", "tiktok", "webchat"]);
    if (error) throw new Error(error.message);
    // A helper's channels only.
    if (!member) return rows ?? [];
    const mine = access.assignedChannels(member);
    return (rows ?? []).filter((r: { id: string }) => mine.includes(r.id));
  });

export const upsertDeployment = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z.object({ workspaceId: z.string().uuid(), deployment: deploymentInput }).parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireChannel(context.userId, data.deployment.integration_id, data.workspaceId, "ai_agent");
    const payload: DeploymentInsert = {
      ...data.deployment,
      workspace_id: data.workspaceId,
    } as DeploymentInsert;
    const { data: row, error } = await context.orbit
      .from("agent_deployments")
      .upsert(payload, { onConflict: "integration_id" })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row;
  });

export const deleteDeployment = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("agent_deployments", data.id);
    await access.requireAccess(context.userId, owner.workspaceId, "ai_agent");
    const { error } = await context.orbit.from("agent_deployments").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getWebChatChatAgentConfiguration = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        integrationId: z.string().uuid(),
        agentId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: integration, error: integrationError } = await context.orbit
      .from("integrations")
      .select("id")
      .eq("id", data.integrationId)
      .eq("workspace_id", data.workspaceId)
      .eq("provider", "webchat")
      .maybeSingle();
    if (integrationError) throw new Error(integrationError.message);
    if (!integration) throw new Error("Web Chat integration not found");

    const { data: profiles, error } = await context.orbit
      .from("webchat_chat_agents")
      .select("agent_key, agent_id, instructions, is_enabled")
      .eq("workspace_id", data.workspaceId)
      .eq("integration_id", data.integrationId)
      .eq("agent_id", data.agentId);
    if (error) throw new Error(error.message);

    const profileByKey = new Map((profiles ?? []).map((profile) => [profile.agent_key, profile]));
    return {
      chatAgents: WEBCHAT_CHAT_AGENT_DEFINITIONS.map((definition) => {
        const profile = profileByKey.get(definition.agentKey);
        return {
          ...definition,
          selected: !!profile,
          enabled: profile?.is_enabled ?? false,
          instructions: profile?.instructions ?? "",
        };
      }),
    };
  });

export const configureWebChatChatAgents = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({ workspaceId: z.string().uuid() })
      .and(webChatChatAgentConfigurationInput)
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertWorkspaceAdmin(context.orbit, data.workspaceId, context.userId);
    const { error } = await context.orbit.rpc("configure_webchat_chat_agents", {
      _workspace_id: data.workspaceId,
      _integration_id: data.integrationId,
      _agent_id: data.agentId,
      _chat_agents: data.chatAgents.map((chatAgent) => ({
        agent_key: chatAgent.agentKey,
        instructions: chatAgent.instructions,
      })) as unknown as Json,
      _business_hours: (data.business_hours ?? {
        always: true,
        tz: "UTC",
      }) as unknown as Json,
      _handoff_keywords: data.handoff_keywords ?? [],
      _handoff_message: data.handoff_message,
      _out_of_hours_message: data.out_of_hours_message,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const disableWebChatChatAgents = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((input) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        integrationId: z.string().uuid(),
        agentId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertWorkspaceAdmin(context.orbit, data.workspaceId, context.userId);
    const { error } = await context.orbit.rpc("disable_webchat_chat_agents", {
      _workspace_id: data.workspaceId,
      _integration_id: data.integrationId,
      _agent_id: data.agentId,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
