// Server functions behind the AI Posts page. Server-only modules are imported
// inside each handler so none of them reach the browser bundle.

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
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

export const listAiPosts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => workspaceOnly.parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    await db.requireMember(context.userId, data.workspaceId);
    return db.listPosts(data.workspaceId);
  });

export const listPostAccounts = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => workspaceOnly.parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    await db.requireMember(context.userId, data.workspaceId);
    return db.listAccounts(data.workspaceId);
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
          imageUrl = await ai.generateImage(data.workspaceId, imagePrompt);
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

      // A deliberate text-only post can't go to Instagram; a failed image
      // leaves the choice alone so the user can retry the picture.
      let chosen = d.platforms;
      if (d.imageAction === "none") {
        chosen = chosen.filter((p) => p !== "instagram");
        if (chosen.length === 0) chosen = ["facebook"];
      }

      draft = {
        caption: d.caption,
        image_url: imageUrl,
        image_prompt: imagePrompt,
        image_error: imageError,
        platforms: chosen,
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
    z.object({ workspaceId: z.string().uuid(), messageId: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });

    const message = await db.getMessage(data.workspaceId, context.userId, data.messageId);
    if (!message.draft) throw new Error("There's no post in this message.");
    if (message.post_id) throw new Error("This post is already in the queue.");

    const accounts = await db.listAccounts(data.workspaceId);
    const post = await db.insertPost({
      workspaceId: data.workspaceId,
      userId: context.userId,
      accountId: accounts.length === 1 ? accounts[0].id : null,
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
            account_id: z.string().uuid().nullable(),
          })
          .partial(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
    if (
      data.patch.image_url &&
      !data.patch.image_url.startsWith(`/uploads/ai-posts/${data.workspaceId}/`)
    ) {
      throw new Error("That image belongs to another workspace.");
    }
    if (data.patch.account_id) {
      const account = await db.accountWithToken(data.workspaceId, data.patch.account_id);
      if (!account) throw new Error("That Page isn't connected to this workspace.");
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
    return db.unapprovePost(data.workspaceId, data.postId);
  });

export const deleteAiPost = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => postRef.parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    await db.requireMember(context.userId, data.workspaceId, { write: true });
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
      return { image_url: await ai.generateImage(data.workspaceId, data.prompt) };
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

/* ------------------------------------------------------------------ */
/*  Facebook connection                                                */
/* ------------------------------------------------------------------ */

export const startPostingConnect = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => workspaceOnly.parse(i))
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    const meta = await import("./meta-posting.server");
    const role = await db.requireMember(context.userId, data.workspaceId, { write: true });
    if (role === "member")
      throw new Error("Only a workspace owner or admin can connect a Facebook Page.");
    const origin = new URL(getRequest().url).origin;
    return {
      url: await meta.buildPostingAuthorizeUrl({
        workspaceId: data.workspaceId,
        userId: context.userId,
        origin,
      }),
    };
  });

export const disconnectPostAccount = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z.object({ workspaceId: z.string().uuid(), accountId: z.string().uuid() }).parse(i),
  )
  .handler(async ({ data, context }) => {
    const db = await import("./ai-posts.server");
    const role = await db.requireMember(context.userId, data.workspaceId, { write: true });
    if (role === "member")
      throw new Error("Only a workspace owner or admin can remove a Facebook Page.");
    await db.deleteAccount(data.workspaceId, data.accountId);
    return { ok: true };
  });
