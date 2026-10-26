// [AGENT-DEFAULTS · Ahasanul] A new workspace's first Facebook Page or
// Instagram account gets a ready "Support Agent", built from the platform's
// agent defaults and switched on for that Page, so it answers like a person
// from the first message. Free plan included.
//
// Only at the start: never when the workspace already has an agent or ever
// had one (the replies marker), so a second Page or a deleted agent never
// brings another. Never throws, so connecting a Page can't fail because of it.

import { sql } from "@/lib/db.server";
import { graphGet } from "@/lib/meta.server";

import { addDefaultRepliesOnce, getAgentDefaults } from "./defaults.server";
import { fillPrompt, PHONE_PLACEHOLDER } from "./types";

const FIRST_AGENT_NAME = "Support Agent";
const OUT_OF_HOURS =
  "Thanks for reaching out! We're currently offline and will reply during business hours.";

type ChannelRow = {
  id: string;
  credentials: { access_token?: string; page_id?: string } | null;
  metadata: { display_name?: string } | null;
  workspace_name: string | null;
};

/** The default model when the workspace can use it, else the free model. */
async function usableModel(workspaceId: string, wanted: string): Promise<string> {
  const { LOCAL_MODEL_OPTION } = await import("@/lib/ai-models");
  if (wanted === LOCAL_MODEL_OPTION.value) return wanted;
  try {
    const { availableBrands, ownBrands, BRAND_PREFIX } = await import("@/lib/ai-provider.server");
    const { getAiAccess } = await import("@/features/byok/access.server");
    let brands = await availableBrands();
    if ((await getAiAccess(workspaceId)).effective === "own") {
      const { ownCredentials } = await import("@/features/byok/keys.server");
      brands = ownBrands(await ownCredentials(workspaceId).catch(() => ({})));
    }
    return brands.some((b) => `${BRAND_PREFIX}${b}` === wanted) ? wanted : LOCAL_MODEL_OPTION.value;
  } catch {
    return LOCAL_MODEL_OPTION.value;
  }
}

/** The Page's public phone number, if it has one. */
async function pagePhone(channel: ChannelRow): Promise<string | null> {
  const { access_token, page_id } = channel.credentials ?? {};
  if (!access_token || !page_id) return null;
  try {
    const r = await graphGet(`/${encodeURIComponent(page_id)}?fields=phone`, access_token);
    const phone = r.ok ? String(r.body?.phone ?? "").trim() : "";
    return phone || null;
  } catch {
    return null;
  }
}

/** {{phone}} becomes the Page's number; without one, the AI points to the Page. */
export function fillPhone(prompt: string, phone: string | null): string {
  if (phone) return prompt.split(PHONE_PLACEHOLDER).join(phone);
  return prompt
    .replace(/\s*Phone:\s*\{\{phone\}\}\.?/g, "")
    .split(PHONE_PLACEHOLDER)
    .join("the phone number on our Facebook Page");
}

export async function setUpFirstAgent(input: {
  workspaceId: string;
  provider: string;
  externalAccountId: string | null | undefined;
  userId?: string | null;
}): Promise<string | null> {
  const { workspaceId, provider, externalAccountId } = input;
  if ((provider !== "messenger" && provider !== "instagram") || !externalAccountId) return null;
  try {
    const { rows: state } = await sql<{ has_agent: boolean; had_defaults: boolean }>(
      `select exists (select 1 from public.ai_agents where workspace_id = $1) as has_agent,
              exists (select 1 from public.workspace_agent_defaults_applied
                       where workspace_id = $1) as had_defaults`,
      [workspaceId],
    );
    if (state[0]?.has_agent || state[0]?.had_defaults) return null;

    const { rows: channels } = await sql<ChannelRow>(
      `select i.id, i.credentials, i.metadata, w.name as workspace_name
         from public.integrations i join public.workspaces w on w.id = i.workspace_id
        where i.workspace_id = $1 and i.provider = $2 and i.external_account_id = $3
          and i.status = 'connected'
        limit 1`,
      [workspaceId, provider, externalAccountId],
    );
    const channel = channels[0];
    if (!channel) return null;

    const defaults = await getAgentDefaults();
    const pageName = channel.metadata?.display_name?.trim() || channel.workspace_name || "";
    const prompt = fillPhone(
      fillPrompt(defaults.system_prompt, { business_name: pageName }),
      await pagePhone(channel),
    );
    const model = await usableModel(workspaceId, defaults.model);

    // Inserted only while the workspace still has no agent, so two Pages
    // connected at once make one agent.
    const { rows: created } = await sql<{ id: string }>(
      `insert into public.ai_agents
         (workspace_id, name, role, description, model, temperature, system_prompt,
          memory_enabled, is_active, tools)
       select $1, $2, $3, $4, $5, $6, $7, true, true, '[]'::jsonb
        where not exists (select 1 from public.ai_agents where workspace_id = $1)
       returning id`,
      [
        workspaceId,
        FIRST_AGENT_NAME,
        "Answers customer messages",
        `Set up automatically when ${pageName || "your Page"} was connected. Change anything you like.`,
        model,
        defaults.temperature,
        prompt,
      ],
    );
    const agentId = created[0]?.id;
    if (!agentId) return null;

    await sql(
      `insert into public.agent_deployments
         (workspace_id, agent_id, integration_id, is_enabled, business_hours,
          handoff_keywords, handoff_message, out_of_hours_message)
       values ($1, $2, $3, true, '{"always": true, "tz": "UTC"}'::jsonb, $4, $5, $6)
       on conflict (integration_id) do nothing`,
      [
        workspaceId,
        agentId,
        channel.id,
        defaults.handoff_keywords,
        defaults.handoff_message,
        OUT_OF_HOURS,
      ],
    );

    const { DEFAULT_COMMENT_AI_INSTRUCTIONS, DEFAULT_PUBLIC_DM_NOTICE } = await import(
      "@/features/comment-automation/constants"
    );
    await sql(
      `insert into public.comment_automation_settings
         (workspace_id, integration_id, is_enabled, mode, agent_id, custom_instructions, public_dm_notice, send_public_dm_notice, delay_seconds, updated_at)
       values ($1, $2, true, 'private_dm', $3, $4, $5, true, 5, now())
       on conflict (integration_id) do nothing`,
      [
        workspaceId,
        channel.id,
        agentId,
        DEFAULT_COMMENT_AI_INSTRUCTIONS,
        DEFAULT_PUBLIC_DM_NOTICE,
      ],
    );

    await addDefaultRepliesOnce(workspaceId, input.userId ?? null);
    console.info("[agent-defaults] first agent set up", { workspaceId, provider, model });
    return agentId;
  } catch (error) {
    console.error(
      "[agent-defaults] couldn't set up the first agent",
      (error as { code?: string })?.code ?? String(error).slice(0, 120),
    );
    return null;
  }
}
