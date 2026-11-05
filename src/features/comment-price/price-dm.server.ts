/**
 * [PRICE-DM · Ahasanul] A price question under a post with no linked Inventory product.
 *
 * The Page's AI answers it from the post, its instructions and its knowledge base. The fixed
 * "which product?" message is kept only as the safety net: it replaces the AI's message when
 * that message states an amount the Page never wrote down.
 */

import type { CustomerLanguage } from "@/features/human-touch/comment-reply.server";
import { sql } from "@/lib/db.server";

/** The fixed message: ask which product the customer means. */
export function askWhichProductDm(lang: CustomerLanguage): string {
  return lang === "english"
    ? "Could you please specify which service or product you are interested in? That way I can assist you accurately."
    : "আপনি কোন সার্ভিস বা পণ্যটি নিয়ে জানতে চাচ্ছেন—সেটা একটু বললে আমি আরও সঠিকভাবে সাহায্য করতে পারি।";
}

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";
const asciiDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));
/** Digits as ASCII, without thousands separators or spaces, so "১০,৭০,০০০" reads 1070000. */
const squash = (s: string) => asciiDigits(s).replace(/[,\s]/g, "");

const CURRENCY = "(?:৳|tk\\.?|bdt|taka|টাকা|লাখ|লক্ষ|lakh|lac|হাজার|hazar)";
const AMOUNT = "\\d[\\d,]*(?:\\.\\d+)?";

/** The amounts in a message that may be prices: any number of 4+ digits, or one next to a
 *  currency word. Phone numbers and years are left out. */
export function priceAmounts(text: string): string[] {
  const ascii = asciiDigits(text);
  const found = new Set<string>();
  const add = (raw: string) => {
    const n = raw.replace(/,/g, "");
    if (/^(?:880)?01\d{9}$/.test(n)) return; // a phone number
    found.add(n);
  };
  for (const m of ascii.matchAll(new RegExp(`(?<![\\d.])${AMOUNT}`, "g"))) {
    if (/^(?:19|20)\d{2}$/.test(m[0])) continue; // a year, unless a currency word is next to it
    if (m[0].replace(/[,.]/g, "").length >= 4) add(m[0]);
  }
  const nearCurrency = new RegExp(
    `${CURRENCY}\\s*(${AMOUNT})|(${AMOUNT})\\s*${CURRENCY}`,
    "giu",
  );
  for (const m of ascii.matchAll(nearCurrency)) add(m[1] ?? m[2]);
  return [...found];
}

/** Whether every amount in the message is written in what the Page gave the AI: the agent's
 *  instructions, its knowledge base, the workspace's Inventory, or the texts passed in. */
export async function pricesAreKnown(
  message: string,
  page: {
    integrationId: string;
    settingsAgentId?: string | null;
    workspaceId: string;
    texts: Array<string | null | undefined>;
  },
): Promise<boolean> {
  const amounts = priceAmounts(message);
  if (amounts.length === 0) return true;
  try {
    // The same agent the comment reply uses: the one chosen in comment settings, else the channel's.
    const { rows } = await sql<{ text: string | null }>(
      `with agent as (
         select a.id, a.system_prompt from public.ai_agents a
          where a.is_active
            and (a.id = $2 or a.id in (select d.agent_id from public.agent_deployments d
                                        where d.integration_id = $1 and d.is_enabled))
          order by (a.id = $2) desc
          limit 1)
       select system_prompt as text from agent
       union all
       select k.content from public.knowledge_chunks k
         join public.agent_knowledge_sources aks on aks.source_id = k.source_id
        where aks.agent_id in (select id from agent)
       union all
       select concat_ws(' ', c.price::text, c.compare_at_price::text) from public.catalog_items c
        where c.workspace_id = $3`,
      [page.integrationId, page.settingsAgentId ?? null, page.workspaceId],
    );
    const known = squash([...rows.map((r) => r.text ?? ""), ...page.texts.map((t) => t ?? "")].join(" "));
    return amounts.every((n) => known.includes(n) || known.includes(n.replace(/\.0+$/, "")));
  } catch {
    return false; // can't check: the fixed message is the safe answer
  }
}
