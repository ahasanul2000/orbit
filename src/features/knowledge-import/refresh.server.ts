// [KNOWLEDGE-UPLOAD · Ahasanul] Daily refresh of linked knowledge: reads every
// "website" source again (web pages, Google Sheets/Docs, Drive files) so a
// changed price list reaches the AI without anyone pressing Re-index.
//
// Only sources not refreshed for 20 hours are touched, so calling it more
// often (or twice) costs nothing extra.

import { sql } from "@/lib/db.server";

const BATCH = 50;

export async function refreshLinkedKnowledge(): Promise<{ refreshed: number; failed: number }> {
  const { rows } = await sql<{ id: string }>(
    `select id from public.knowledge_sources
      where kind = 'website' and url is not null and status <> 'indexing'
        and updated_at < now() - interval '20 hours'
      order by updated_at asc
      limit ${BATCH}`,
  );
  if (rows.length === 0) return { refreshed: 0, failed: 0 };

  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const { reindexSourceById } = await import("@/lib/knowledge.functions");
  let refreshed = 0;
  let failed = 0;
  for (const { id } of rows) {
    try {
      await reindexSourceById(orbitAdmin, id);
      refreshed++;
    } catch (e) {
      // The source keeps the error message; the knowledge base shows it.
      failed++;
      console.warn("[knowledge-refresh] failed", { id, error: (e as Error).message });
    }
  }
  return { refreshed, failed };
}
