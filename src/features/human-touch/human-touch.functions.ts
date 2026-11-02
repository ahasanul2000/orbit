// [HUMAN-TOUCH · Ahasanul] Reading and changing an agent's human-touch
// switches. Members of the agent's workspace read them; viewers can't change.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import type { HumanTouch } from "./types";

const target = z.object({ workspaceId: z.string().uuid(), agentId: z.string().uuid() });

export const getHumanTouchSettings = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => target.parse(i))
  .handler(async ({ data, context }): Promise<HumanTouch> => {
    const db = await import("./settings.server");
    await db.requireAgentAccess(context.userId, data.workspaceId, data.agentId);
    const { getHumanTouch } = await import("./human-touch.server");
    return getHumanTouch(data.agentId);
  });

export const saveHumanTouchSettings = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    target
      .extend({
        settings: z.object({
          address_by_name: z.boolean(),
          typing_delay: z.boolean(),
          split_messages: z.boolean(),
        }),
      })
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<HumanTouch> => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "ai_agent");
    const db = await import("./settings.server");
    await db.requireAgentAccess(context.userId, data.workspaceId, data.agentId, { write: true });
    return db.saveHumanTouch(data.workspaceId, data.agentId, context.userId, data.settings);
  });
