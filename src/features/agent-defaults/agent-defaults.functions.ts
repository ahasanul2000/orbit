// [AGENT-DEFAULTS · Ahasanul] Server functions: anyone signed in reads the
// defaults (the new-agent form fills itself from them); only platform admins
// change them.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import { MAX_PROMPT_LENGTH, type AgentDefaults } from "./types";

const defaultsInput = z.object({
  system_prompt: z.string().max(MAX_PROMPT_LENGTH),
  model: z.string().min(1).max(100),
  temperature: z.number().min(0).max(2),
  handoff_keywords: z.array(z.string().trim().min(1).max(60)).max(20),
  handoff_message: z.string().trim().min(1).max(1000),
  common_replies: z
    .array(
      z.object({
        keywords: z.array(z.string().trim().min(1).max(80)).min(1).max(30),
        reply: z.string().trim().min(1).max(2000),
        match_mode: z.enum(["short", "anywhere"]),
      }),
    )
    .max(50),
});

export const getAgentDefaults = createServerFn({ method: "GET" })
  .middleware([requireOrbitAuth])
  .handler(async (): Promise<AgentDefaults> => {
    const d = await import("./defaults.server");
    return d.getAgentDefaults();
  });

export const saveAgentDefaults = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => defaultsInput.parse(i))
  .handler(async ({ data, context }): Promise<AgentDefaults> => {
    const d = await import("./defaults.server");
    await d.requirePlatformAdmin(context.userId);
    return d.saveAgentDefaults(data, context.userId);
  });
