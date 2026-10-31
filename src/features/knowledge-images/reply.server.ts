// [KNOWLEDGE-IMAGES · Ahasanul] What happens to an AI reply before it goes
// out: the photo and handover tags come out of the text, and the photos it
// asked for are looked up among the agent's own knowledge base photos.

import { aiChat } from "@/lib/ai-provider.server";
import type { AiUsageContext } from "@/features/accounting/types";
import { sql } from "@/lib/db.server";

import { IMAGE_KIND, photoCode, readReplyTags, type KnowledgePhoto } from "./types";

/** The photos with these codes that the agent's knowledge base has, in the
 *  order asked. Codes it doesn't have are dropped. */
export async function photosFor(agentId: string, codes: string[]): Promise<KnowledgePhoto[]> {
  if (codes.length === 0) return [];
  try {
    const { rows } = await sql<KnowledgePhoto>(
      `select s.id, s.title, s.url
         from public.knowledge_sources s
         join public.agent_knowledge_sources aks on aks.source_id = s.id and aks.agent_id = $1
        where s.kind = $2 and s.url is not null
          and left(replace(s.id::text, '-', ''), 8) = any($3::text[])`,
      [agentId, IMAGE_KIND, codes],
    );
    return codes
      .map((code) => rows.find((r) => photoCode(r.id) === code))
      .filter((r): r is KnowledgePhoto => Boolean(r));
  } catch (e) {
    console.warn("[knowledge-images] photo lookup failed", (e as Error).message);
    return [];
  }
}

/** The reply as the customer should see it, the photos to send after it, and
 *  whether the AI asked to hand the chat to the team. */
export async function finishReply(
  reply: string,
  params: { agentId: string; sendsPhotos: boolean },
): Promise<{ text: string; photos: KnowledgePhoto[]; handover: boolean }> {
  const { text, codes, handover } = readReplyTags(reply);
  const photos = params.sendsPhotos ? await photosFor(params.agentId, codes) : [];
  return { text, photos, handover };
}

type ImagePart = { type: "image_url"; image_url: { url: string } };

/** A few words naming what the customer's photo shows, to search a large
 *  knowledge base with when their message doesn't name the product
 *  ("price?"). Empty if the AI can't say. */
export async function photoSearchWords(params: {
  model: string;
  images: ImagePart[];
  usage?: AiUsageContext;
}): Promise<string> {
  if (params.images.length === 0) return "";
  try {
    const res = await aiChat(
      {
        model: params.model,
        temperature: 0,
        max_tokens: 60,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Name the product or item in this photo, with any brand, model or words printed on it, in under 20 words. Write only those words.",
              },
              ...params.images,
            ],
          },
        ],
      },
      params.usage,
    );
    if (!res.ok) return "";
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return (json.choices?.[0]?.message?.content ?? "").trim().slice(0, 300);
  } catch {
    return "";
  }
}
