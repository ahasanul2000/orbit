// [COMMON-REPLIES · Ahasanul] Server functions behind the Common replies
// page. Server modules are imported inside each handler so none of them reach
// the browser bundle.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import {
  MATCH_MODES,
  MAX_KEYWORD_LENGTH,
  MAX_KEYWORDS,
  MAX_REPLY_LENGTH,
  type CommonReply,
} from "./match";

const fields = z.object({
  keywords: z
    .array(z.string().trim().min(1).max(MAX_KEYWORD_LENGTH))
    .min(1, "Add at least one keyword.")
    .max(MAX_KEYWORDS),
  reply: z.string().trim().min(1, "Write the reply.").max(MAX_REPLY_LENGTH),
  agent_ids: z.array(z.string().uuid()).max(100),
  match_mode: z.enum(MATCH_MODES),
  is_enabled: z.boolean(),
});

export const listCommonReplies = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }): Promise<CommonReply[]> => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "common_replies");
    const db = await import("./common-replies.server");
    await db.requireMember(context.userId, data.workspaceId);
    return db.listReplies(data.workspaceId);
  });

export const createCommonReply = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => fields.extend({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }): Promise<CommonReply> => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "common_replies");
    const db = await import("./common-replies.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    const { workspaceId, ...input } = data;
    return db.createReply(workspaceId, context.userId, input);
  });

export const updateCommonReply = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        replyId: z.string().uuid(),
        patch: fields.partial(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<CommonReply> => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "common_replies");
    const db = await import("./common-replies.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    return db.updateReply(data.workspaceId, data.replyId, data.patch);
  });

export const deleteCommonReply = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z.object({ workspaceId: z.string().uuid(), replyId: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "common_replies");
    const db = await import("./common-replies.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    await db.deleteReply(data.workspaceId, data.replyId);
    return { ok: true };
  });
