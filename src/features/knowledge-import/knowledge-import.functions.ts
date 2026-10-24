// [KNOWLEDGE-UPLOAD · Ahasanul] Reads an uploaded file and returns its text.
// The knowledge base form then saves it like pasted text, so indexing stays
// the knowledge base's own.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";

export type ExtractedFile = {
  title: string;
  text: string;
  truncated: boolean;
  /** [KNOWLEDGE-ORGANIZE · Ahasanul] Whether the AI tidied the text, and what to check. */
  organized: boolean;
  warnings: string[];
};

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
  .handler(async ({ data, context }): Promise<ExtractedFile> => {
    const { sql } = await import("@/lib/db.server");
    const { rows } = await sql<{ role: string }>(
      `select role from public.workspace_members where workspace_id = $1 and user_id = $2 limit 1`,
      [data.workspaceId, context.userId],
    );
    if (!rows[0]) throw new Error("You don't have access to this workspace.");
    if (rows[0].role === "viewer") throw new Error("Viewers can't add knowledge.");

    const comma = data.dataUrl.indexOf(",");
    const mime = data.dataUrl.slice(5, data.dataUrl.indexOf(";")) || null;
    const buf = Buffer.from(data.dataUrl.slice(comma + 1), "base64");
    const { extractText } = await import("./extract.server");
    const { text: raw, truncated } = await extractText(buf, data.fileName, mime);
    const { organizeText } = await import("./organize.server");
    const { text, organized, warnings } = await organizeText({
      text: raw,
      fileName: data.fileName,
      workspaceId: data.workspaceId,
      userId: context.userId,
    });
    // "x.xlsx.docx" → "x"
    const title = data.fileName.replace(/(\.(xlsx|xls|csv|tsv|pdf|docx|doc|txt|md))+$/i, "");
    return { title: title || data.fileName, text, truncated, organized, warnings };
  });
