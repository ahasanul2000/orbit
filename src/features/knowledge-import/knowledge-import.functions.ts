// [KNOWLEDGE-UPLOAD · Ahasanul] Reads an uploaded file and returns its text.
// The knowledge base form then saves it like pasted text, so indexing stays
// the knowledge base's own.
// [KNOWLEDGE-ORGANIZE · Ahasanul] The text comes back in pieces, which the
// upload box has organized one at a time, so it can show how far along it is.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

import type { PieceResult } from "./organize";

/** The file as the form receives it, once organized. */
export type ExtractedFile = {
  title: string;
  text: string;
  truncated: boolean;
  /** [KNOWLEDGE-ORGANIZE · Ahasanul] Whether the AI tidied the text, and what to check. */
  organized: boolean;
  warnings: string[];
};

/** The file read, before organizing: its text and the pieces to organize it in
 *  (none for a file too long to organize, with a warning saying so). */
export type ReadFile = Omit<ExtractedFile, "organized"> & { parts: string[] };

// [KNOWLEDGE-IMAGES · Ahasanul] Exported: photo uploads check the same.
export async function assertCanAdd(workspaceId: string, userId: string) {
  const { sql } = await import("@/lib/db.server");
  const { rows } = await sql<{ role: string }>(
    `select role from public.workspace_members where workspace_id = $1 and user_id = $2 limit 1`,
    [workspaceId, userId],
  );
  // [ADMIN-WORKSPACE · Ahasanul] the Super Admin inside the account works as its owner
  if (!rows[0] && (await (await import("@/features/users/access.server")).isPlatformAdmin(userId)))
    return;
  if (!rows[0]) throw new Error("You don't have access to this workspace.");
  if (rows[0].role === "viewer") throw new Error("Viewers can't add knowledge.");
  // [ROLE-FIX · Ahasanul]
  const access = await import("@/features/users/access.server");
  await access.requireAccess(userId, workspaceId, "knowledge");
}

export const extractKnowledgeFile = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        fileName: z.string().min(1).max(300),
        // A data URL; 10 MB of file is about 13.4 MB of base64.
        dataUrl: z.string().startsWith("data:").max(14_500_000),
      })
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<ReadFile> => {
    await assertCanAdd(data.workspaceId, context.userId);

    const comma = data.dataUrl.indexOf(",");
    const mime = data.dataUrl.slice(5, data.dataUrl.indexOf(";")) || null;
    const buf = Buffer.from(data.dataUrl.slice(comma + 1), "base64");
    const { extractText } = await import("./extract.server");
    const { text, truncated } = await extractText(buf, data.fileName, mime);
    const { planPieces } = await import("./organize.server");
    const { parts, warnings } = planPieces(text);
    // "x.xlsx.docx" → "x"
    const title = data.fileName.replace(/(\.(xlsx|xls|csv|tsv|pdf|docx|doc|txt|md))+$/i, "");
    return { title: title || data.fileName, text, truncated, parts, warnings };
  });

/** [KNOWLEDGE-ORGANIZE · Ahasanul] One piece of a read file, organized and
 *  checked; null when the AI couldn't answer, so the piece stays as it was. */
export const organizeKnowledgePiece = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        fileName: z.string().min(1).max(300),
        piece: z.string().min(1).max(10_000),
        part: z.string().max(40),
      })
      .parse(i),
  )
  .handler(async ({ data, context }): Promise<PieceResult | null> => {
    await assertCanAdd(data.workspaceId, context.userId);
    const { organizePiece } = await import("./organize.server");
    return organizePiece({ ...data, userId: context.userId });
  });
