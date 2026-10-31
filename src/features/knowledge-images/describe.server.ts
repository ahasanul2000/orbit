// [KNOWLEDGE-IMAGES · Ahasanul] The AI looks at an uploaded photo once and
// writes what the knowledge base keeps for it: a short name and a description
// with every word printed on it. A person checks both before saving, since a
// look-alike product (Supro vs Maxximo) is easy to get wrong.

import { aiChat } from "@/lib/ai-provider.server";

const PROMPT = `You describe a business's photo for its customer-service knowledge base. The chatbot will read your description to answer customers and to decide when to send this photo.

Answer with one JSON object and nothing else:
{"title": "...", "description": "..."}

- title: a short name for the photo, naming the product as printed on it (brand, model, variant), and what kind of picture it is, e.g. "Mahindra Supro Maxi Truck T4 poster". At most 80 characters.
- description: in English, then the printed words exactly as written:
  1. What the photo shows: the product, its colour, the angle (front, side), the setting, and whether it is a plain product photo, an advert/poster, a price list or something else.
  2. "Text on the photo:" followed by every word, number and price printed on it, line by line, in its own language and script (keep Bangla as Bangla, Bangla digits as they are). Don't translate or correct it.
- Only write what you can see. If something can't be read, say so instead of guessing. Never invent prices, specifications or model names.`;

/** The AI's name and description for the photo; empty ones if it couldn't say. */
export async function describeImage(params: {
  dataUrl: string;
  workspaceId: string;
  userId: string;
}): Promise<{ title: string; description: string }> {
  const res = await aiChat(
    {
      model: "brand/gemini",
      temperature: 0,
      messages: [
        { role: "system", content: PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: "Describe this photo." },
            { type: "image_url", image_url: { url: params.dataUrl } },
          ],
        },
      ],
    },
    { workspaceId: params.workspaceId, userId: params.userId, feature: "knowledge_import" },
  );
  if (!res.ok) throw new Error(`The AI couldn't read this photo (${res.status}).`);
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return parseDescription(json.choices?.[0]?.message?.content ?? "");
}

/** Reads the AI's JSON answer; a reply that isn't JSON becomes the description. */
export function parseDescription(reply: string): { title: string; description: string } {
  const raw = reply.trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  try {
    const parsed = JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
    const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    return { title: text(parsed.title).slice(0, 200), description: text(parsed.description) };
  } catch {
    return { title: "", description: raw };
  }
}
