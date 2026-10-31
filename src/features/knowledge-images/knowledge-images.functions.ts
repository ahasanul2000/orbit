// [KNOWLEDGE-IMAGES · Ahasanul] Adding photos to the knowledge base: the AI
// describes a photo for the form, then the checked photo is saved, switched
// on for the agents and indexed like any other source.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import { IMAGE_KIND, MAX_IMAGE_BYTES } from "./types";

// A data URL of MAX_IMAGE_BYTES is about 4/3 as long.
const dataUrl = z
  .string()
  .startsWith("data:image/")
  .max(Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 100);

export const describeKnowledgeImage = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid(), dataUrl }).parse(i))
  .handler(async ({ data, context }) => {
    const { assertCanAdd } = await import("@/features/knowledge-import/knowledge-import.functions");
    await assertCanAdd(data.workspaceId, context.userId);
    const { decodeImage } = await import("./storage.server");
    decodeImage(data.dataUrl);
    const { describeImage } = await import("./describe.server");
    return describeImage({ ...data, userId: context.userId });
  });

export const addKnowledgeImage = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        dataUrl,
        title: z.string().trim().min(1).max(200),
        description: z.string().trim().min(1).max(20_000),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { assertCanAdd } = await import("@/features/knowledge-import/knowledge-import.functions");
    await assertCanAdd(data.workspaceId, context.userId);
    const { saveKnowledgeImage, deleteKnowledgeImage } = await import("./storage.server");
    const url = await saveKnowledgeImage(data.workspaceId, data.dataUrl);

    const { data: row, error } = await context.orbit
      .from("knowledge_sources")
      .insert({
        workspace_id: data.workspaceId,
        title: data.title,
        kind: IMAGE_KIND,
        url,
        content: data.description,
        status: "pending",
      })
      .select("id")
      .single();
    if (error || !row) {
      await deleteKnowledgeImage(data.workspaceId, url);
      throw new Error(error?.message ?? "Couldn't save the photo.");
    }

    const { linkSourceToAgents } = await import("@/features/knowledge-import/link.server");
    await linkSourceToAgents(data.workspaceId, row.id);
    const { reindexSourceById } = await import("@/lib/knowledge.functions");
    try {
      await reindexSourceById(context.orbit, row.id);
    } catch (e) {
      console.error("[knowledge-images] index failed", e);
    }
    return { id: row.id as string };
  });
