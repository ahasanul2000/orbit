// Server functions behind the AI Posts page. Server-only modules are imported
// inside each handler so none of them reach the browser bundle.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import { defaultPostTime } from "./parse";
import { MAX_CAPTION_LENGTH, PLATFORMS, type ChatMessage, type PostDraft } from "./types";

const workspaceOnly = z.object({ workspaceId: z.string().uuid() });
const postRef = z.object({ workspaceId: z.string().uuid(), postId: z.string().uuid() });
const platforms = z.array(z.enum(PLATFORMS)).min(1);
// A data URL of an 8 MB image is about 11 MB of text.
const dataUrl = z.string().startsWith("data:image/").max(12_000_000);

/* ------------------------------------------------------------------ */
/*  Reading                                                            */
/* ------------------------------------------------------------------ */

/** [ROLE-FIX · Ahasanul] A helper can act only on posts on their own Pages. */
async function requireOwnPost(workspaceId: string, postId: string, userId: string) {
  const db = await import("./ai-posts.server");
  const targets = await import("./targets.server");
  const post = await db.getPost(workspaceId, postId);
  const others = await targets.otherPageIds(workspaceId, userId);
  if ((post.page_ids ?? []).some((id) => others.has(id))) {
    throw new Error("You don't have permission to do this.");
  }
}

export const listAiPosts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => workspaceOnly.parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    await db.requireMember(context.userId, data.workspaceId);
    // [ROLE-FIX · Ahasanul] A helper's queue: posts on their own Pages.
    const targets = await import("./targets.server");
    const posts = await db.listPosts(data.workspaceId);
    const others = await targets.otherPageIds(data.workspaceId, context.userId);
    return posts.filter((p) => !(p.page_ids ?? []).some((id) => others.has(id)));
  });

/** The Pages connected in Settings → Integrations that posts can go to. */
export const listPostTargets = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => workspaceOnly.parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    const targets = await import("./targets.server");
    await db.requireMember(context.userId, data.workspaceId);
    return targets.listTargets(data.workspaceId, context.userId);
  });

/** [POST-ANALYTICS · Ahasanul] Reach and engagement of the latest posts on the
 *  picked Pages, asked of Meta. Empty means the workspace's first Page. */
export const getPostAnalytics = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    workspaceOnly.extend({ pageIds: z.array(z.string().max(64)).max(50).default([]) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    const targets = await import("./targets.server");
    const analytics = await import("./analytics.server");
    await db.requireMember(context.userId, data.workspaceId);
    const pageIds = await targets.connectedPageIds(data.workspaceId, data.pageIds, context.userId); // [ROLE-FIX · Ahasanul]
    return analytics.postAnalytics(data.workspaceId, pageIds);
  });

export const getLatestPostChat = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => workspaceOnly.parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    await db.requireMember(context.userId, data.workspaceId);
    return db.latestThread(data.workspaceId, context.userId);
  });

/* ------------------------------------------------------------------ */
/*  Chat                                                               */
/* ------------------------------------------------------------------ */

export const sendPostChat = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        threadId: z.string().uuid().nullable(),
        message: z.string().max(4000),
        imageDataUrl: dataUrl.nullable(),
        timeZone: z.string().max(64).default("UTC"),
      })
      .refine((v) => v.message.trim() || v.imageDataUrl, "Write a message or attach a photo.")
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<{ threadId: string; messages: ChatMessage[] }> => {
    const db = await import("./ai-posts.server");
    const ai = await import("./post-ai.server");
    const storage = await import("./storage.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });

    const threadId = data.threadId ?? crypto.randomUUID();
    const history = data.threadId
      ? await db.threadMessages(data.workspaceId, context.userId, threadId)
      : [];

    let timeZone = data.timeZone;
    try {
      new Intl.DateTimeFormat("en", { timeZone });
    } catch {
      timeZone = "UTC";
    }

    const uploadedNow = data.imageDataUrl
      ? await storage.saveDataUrlImage(data.workspaceId, data.imageDataUrl)
      : null;
    const previousDraft =
      [...history].reverse().find((m) => m.role === "assistant" && m.draft)?.draft ?? null;
    const latestUpload =
      uploadedNow ??
      [...history].reverse().find((m) => m.role === "user" && m.image_url)?.image_url ??
      null;

    const answer = await ai.writePost({
      workspaceId: data.workspaceId,
      history,
      message: data.message,
      imageDataUrl: data.imageDataUrl,
      hasUpload: Boolean(latestUpload),
      hasPreviousImage: Boolean(previousDraft?.image_url),
      timeZone,
      userId: context.userId, // [ACCOUNTING · Ahasanul]
    });

    let draft: PostDraft | null = null;
    if (answer.draft) {
      const d = answer.draft;
      let imageUrl: string | null = null;
      let imagePrompt: string | null = null;
      let imageError: string | null = null;

      if (d.imageAction === "new") {
        imagePrompt = d.imagePrompt ?? d.caption.slice(0, 400);
        try {
          imageUrl = await ai.generateImage(data.workspaceId, imagePrompt, context.userId);
        } catch (error) {
          if (!(error instanceof ai.ImageGenerationError))
            console.error("[ai-posts] image failed", error);
          imageError =
            error instanceof ai.ImageGenerationError
              ? error.message
              : "The image couldn't be created.";
        }
      } else if (d.imageAction === "keep" && previousDraft) {
        imageUrl = previousDraft.image_url;
        imagePrompt = previousDraft.image_prompt;
      } else if (d.imageAction === "uploaded") {
        imageUrl = latestUpload;
      }

      draft = {
        caption: d.caption,
        image_url: imageUrl,
        image_prompt: imagePrompt,
        image_error: imageError,
        platforms: d.platforms,
        // The assistant is meant to suggest a time; if it gave none we still do.
        scheduled_at: d.scheduledAt ?? defaultPostTime(new Date(), timeZone),
      };
    }

    const userMessage = await db.insertMessage({
      workspaceId: data.workspaceId,
      userId: context.userId,
      threadId,
      role: "user",
      content: data.message.trim(),
      imageUrl: uploadedNow,
    });
    const assistantMessage = await db.insertMessage({
      workspaceId: data.workspaceId,
      userId: context.userId,
      threadId,
      role: "assistant",
      content: answer.reply,
      draft,
    });
    return { threadId, messages: [userMessage, assistantMessage] };
  });

/** "Add to queue" on a draft in the chat. */
export const addDraftToQueue = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        messageId: z.string().uuid(),
        // The Pages picked at the top of the page; empty means the first one.
        pageIds: z.array(z.string().max(64)).max(50).default([]),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    const targets = await import("./targets.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });

    const message = await db.getMessage(data.workspaceId, context.userId, data.messageId);
    if (!message.draft) throw new Error("There's no post in this message.");
    if (message.post_id) throw new Error("This post is already in the queue.");

    // Only keep Pages that are actually connected to this workspace.
    const pageIds = await targets.connectedPageIds(data.workspaceId, data.pageIds, context.userId); // [ROLE-FIX · Ahasanul]
    const post = await db.insertPost({
      workspaceId: data.workspaceId,
      userId: context.userId,
      pageIds,
      caption: message.draft.caption,
      imageUrl: message.draft.image_url,
      imagePrompt: message.draft.image_prompt,
      platforms: message.draft.platforms,
      scheduledAt: message.draft.scheduled_at,
    });
    await db.linkMessageToPost(message.id, post.id);
    return post;
  });

/* ------------------------------------------------------------------ */
/*  Queue                                                              */
/* ------------------------------------------------------------------ */

export const updateAiPost = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    postRef
      .extend({
        patch: z
          .object({
            caption: z.string().min(1).max(MAX_CAPTION_LENGTH),
            image_url: z.string().startsWith("/uploads/ai-posts/").max(300).nullable(),
            image_prompt: z.string().max(2000).nullable(),
            platforms,
            scheduled_at: z.string().datetime({ offset: true }).nullable(),
            page_ids: z.array(z.string().max(64)).max(50),
          })
          .partial(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    const targets = await import("./targets.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    await requireOwnPost(data.workspaceId, data.postId, context.userId); // [ROLE-FIX · Ahasanul]
    if (
      data.patch.image_url &&
      !data.patch.image_url.startsWith(`/uploads/ai-posts/${data.workspaceId}/`)
    ) {
      throw new Error("That image belongs to another workspace.");
    }
    if (data.patch.page_ids) {
      const known = await targets.connectedPageIds(data.workspaceId, data.patch.page_ids, context.userId); // [ROLE-FIX · Ahasanul]
      if (known.length !== new Set(data.patch.page_ids).size) {
        throw new Error("One of those Pages isn't connected to this workspace.");
      }
      data.patch.page_ids = known;
    }
    return db.updatePost(data.workspaceId, data.postId, data.patch);
  });

/** Approve for the scheduled time, or approve and publish straight away. */
export const approveAiPost = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => postRef.extend({ now: z.boolean().default(false) }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    const { platformProblem } = await import("./types");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    await requireOwnPost(data.workspaceId, data.postId, context.userId); // [ROLE-FIX · Ahasanul]

    const current = await db.getPost(data.workspaceId, data.postId);
    const problem = platformProblem(current.platforms, Boolean(current.image_url));
    if (problem) throw new Error(problem);
    if (!data.now && current.scheduled_at && new Date(current.scheduled_at) <= new Date()) {
      throw new Error(
        "The scheduled time has already passed. Pick a new time, or choose Post now.",
      );
    }

    const approved = await db.approvePost(data.workspaceId, data.postId, context.userId, {
      now: data.now,
    });
    if (!data.now) return approved;
    const { publishClaimed } = await import("./publish.server");
    return publishClaimed(approved);
  });

export const unapproveAiPost = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => postRef.parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    await requireOwnPost(data.workspaceId, data.postId, context.userId); // [ROLE-FIX · Ahasanul]
    return db.unapprovePost(data.workspaceId, data.postId);
  });

export const deleteAiPost = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => postRef.parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    await requireOwnPost(data.workspaceId, data.postId, context.userId); // [ROLE-FIX · Ahasanul]
    await db.deletePost(data.workspaceId, data.postId);
    return { ok: true };
  });

/* ------------------------------------------------------------------ */
/*  Images                                                             */
/* ------------------------------------------------------------------ */

export const generatePostImage = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z.object({ workspaceId: z.string().uuid(), prompt: z.string().min(3).max(2000) }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    const ai = await import("./post-ai.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    try {
      return { image_url: await ai.generateImage(data.workspaceId, data.prompt, context.userId) };
    } catch (error) {
      if (error instanceof ai.ImageGenerationError) throw new Error(error.message);
      console.error("[ai-posts] image failed", error);
      throw new Error("The image couldn't be created. Please try again.");
    }
  });

export const uploadPostImage = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid(), dataUrl }).parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    const storage = await import("./storage.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    return { image_url: await storage.saveDataUrlImage(data.workspaceId, data.dataUrl) };
  });
