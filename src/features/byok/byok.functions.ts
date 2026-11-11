// [BYOK · Ahasanul] Server functions behind the AI keys page and the AI source
// switch. Keys are for workspace owners and admins; anyone in the workspace
// may read which AI is in use (the agent page needs it).

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import { ADDABLE_PROVIDERS, BYOK_PROVIDERS, type AiAccess, type SavedKey } from "./types";

const ws = z.object({ workspaceId: z.string().uuid() });
const provider = z.enum(BYOK_PROVIDERS);

export type AiKeysPage = { access: AiAccess; keys: SavedKey[]; can_manage: boolean };

export const getAiKeysPage = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => ws.parse(i))
  .handler(async ({ data, context }): Promise<AiKeysPage> => {
    const keys = await import("./keys.server");
    const { getAiAccess } = await import("./access.server");
    const role = await keys.workspaceRole(context.userId, data.workspaceId);
    const canManage = role === "owner" || role === "admin";
    return {
      access: await getAiAccess(data.workspaceId, { fresh: true }),
      keys: canManage ? await keys.listKeys(data.workspaceId) : [],
      can_manage: canManage,
    };
  });

/** Which AI the workspace answers with; for the switch on the agent page. */
export const getAiAccessInfo = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => ws.parse(i))
  .handler(async ({ data, context }): Promise<AiAccess & { can_manage: boolean }> => {
    const keys = await import("./keys.server");
    const { getAiAccess } = await import("./access.server");
    const role = await keys.workspaceRole(context.userId, data.workspaceId);
    return {
      ...(await getAiAccess(data.workspaceId)),
      can_manage: role === "owner" || role === "admin",
    };
  });

export const saveAiKey = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    ws
      .extend({
        provider,
        apiKey: z.string().trim().min(8, "That doesn't look like an API key.").max(500),
        baseUrl: z.string().trim().url().max(300).nullable().default(null),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const keys = await import("./keys.server");
    const { getAiAccess } = await import("./access.server");
    const { checkModels } = await import("./test.server");
    await keys.requireKeyManager(context.userId, data.workspaceId);
    const access = await getAiAccess(data.workspaceId, { fresh: true });
    if (!access.subscription_valid) {
      throw new Error("Your own API keys need the Subscription mode. Buy or renew it in Billing.");
    }
    // [AI-BALANCE-ALERT · Ahasanul] A new key only for a provider still offered;
    // a key saved before may still be replaced.
    if (
      !ADDABLE_PROVIDERS.includes(data.provider) &&
      !(await keys.listKeys(data.workspaceId)).some((k) => k.provider === data.provider)
    ) {
      throw new Error("Only an OpenRouter key can be added.");
    }
    await keys.saveKey({
      workspaceId: data.workspaceId,
      userId: context.userId,
      provider: data.provider,
      apiKey: data.apiKey,
      baseUrl: data.baseUrl,
    });
    // Saving a key is exactly when we can find out what it can reach.
    const check = await checkModels(data.provider, { apiKey: data.apiKey, baseUrl: data.baseUrl });
    await keys.recordTest(
      data.workspaceId,
      data.provider,
      check.working.length > 0,
      check.working.length ? null : (check.results[0]?.error ?? "no model answered"),
    );
    return check;
  });

/** Asks each model to answer on the saved key, like Model API keys' Check models. */
export const checkAiKeyModels = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => ws.extend({ provider }).parse(i))
  .handler(async ({ data, context }) => {
    const keys = await import("./keys.server");
    const { checkModels } = await import("./test.server");
    await keys.requireKeyManager(context.userId, data.workspaceId);
    keys.forgetCredentials(data.workspaceId);
    const cred = (await keys.ownCredentials(data.workspaceId))[data.provider];
    if (!cred) {
      throw new Error("This key is hidden or couldn't be read. Turn it on, or enter it again.");
    }
    const check = await checkModels(data.provider, cred);
    await keys.recordTest(
      data.workspaceId,
      data.provider,
      check.working.length > 0,
      check.working.length ? null : (check.results[0]?.error ?? "no model answered"),
    );
    return check;
  });

export const deleteAiKey = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => ws.extend({ provider }).parse(i))
  .handler(async ({ data, context }) => {
    const keys = await import("./keys.server");
    await keys.requireKeyManager(context.userId, data.workspaceId);
    await keys.deleteKey(data.workspaceId, data.provider);
    return { ok: true };
  });

export const setAiKeyEnabled = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => ws.extend({ provider, enabled: z.boolean() }).parse(i))
  .handler(async ({ data, context }) => {
    const keys = await import("./keys.server");
    await keys.requireKeyManager(context.userId, data.workspaceId);
    await keys.setKeyEnabled(data.workspaceId, data.provider, data.enabled);
    return { ok: true };
  });

export const setAiSource = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => ws.extend({ source: z.enum(["own", "orbit"]) }).parse(i))
  .handler(async ({ data, context }) => {
    const keys = await import("./keys.server");
    await keys.requireKeyManager(context.userId, data.workspaceId);
    await keys.setAiSource(data.workspaceId, context.userId, data.source);
    return { ok: true };
  });
