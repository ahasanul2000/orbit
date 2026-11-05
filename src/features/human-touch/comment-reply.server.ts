// [HUMAN-TOUCH · Ahasanul] Comment automation answers with the Page's own AI
// agent, the same one that replies in Messenger: its prompt, knowledge base,
// model and common replies, plus the Page's name and Sir/Ma'am. On top of that
// it gets a few rules for comments (public, short, no personal details).
//
// Returns null when the Page has no active agent; the caller then uses its
// own prompt, as before.

import { runAgentTurn } from "@/lib/agent-runtime.server";
import { sql } from "@/lib/db.server";
import { COMMENT_AI_MAX_CHARS } from "@/features/comment-automation/constants"; // [FEATURE · Ahasanul]
import { graphGet } from "@/lib/meta.server";

import { humanTouchPrompt, prepareHumanTouch } from "./human-touch.server";
import { callableNumbers, plainText } from "./types";

type Agent = { id: string; model: string; temperature: number | string; system_prompt: string };

/** [COMMENT-RULES · Ahasanul] The agent's answer when this comment should get no reply. */
export const NO_REPLY = "[no-reply]";

export type CommentReplyInput = {
  kind: "public" | "dm";
  workspaceId: string;
  integrationId: string;
  platform: "facebook" | "instagram" | string;
  /** The agent chosen in the automation settings, if any. */
  settingsAgentId?: string | null;
  credentials: { access_token?: string; page_id?: string } | null;
  externalAccountId?: string | null;
  senderName?: string | null;
  message: string;
  postCaption?: string | null;
  /** The post's id on Facebook/Instagram, to read its text when we haven't saved it. */
  externalPostId?: string | null;
  /** [COMMENT-RULES · Ahasanul] Whether a private message really went out (public replies only). */
  dmSent?: boolean;
  /** [COMMENT-RULES · Ahasanul] The agent's prompt answers Banglish in Bangla, so our rule stays out. */
  pageSetsLanguage?: boolean;
  /** Earlier comments in the thread (public replies only). */
  history?: { role: "user" | "assistant"; content: string }[];
  /** The automation's own instructions, kept as extra guidance. */
  extraInstructions?: string | null;
  /** Direct linked inventory product for this post, if matched. */
  linkedProduct?: {
    id: string;
    name: string;
    sku?: string | null;
    price: number | string;
    compare_at_price?: number | string | null;
    currency?: string | null;
    status: string;
    specification?: string | null;
    warranty?: string | null;
    attributes?: any;
    stock_quantity?: number | null;
    track_stock?: boolean | null;
    action_url?: string | null;
  } | null;
};

/** The agent for this Page: the one picked in the automation settings, else
 *  the one deployed on the Page. Only active agents. */
async function agentFor(
  integrationId: string,
  settingsAgentId?: string | null,
): Promise<Agent | null> {
  try {
    const { rows } = await sql<Agent>(
      `select a.id, a.model, a.temperature, a.system_prompt
         from public.ai_agents a
        where a.is_active
          and (a.id = $2 or a.id in (select d.agent_id from public.agent_deployments d
                                      where d.integration_id = $1 and d.is_enabled))
        order by (a.id = $2) desc
        limit 1`,
      [integrationId, settingsAgentId ?? null],
    );
    return rows[0] ?? null;
  } catch {
    return null; // can't tell: answer the old way
  }
}

/** [COMMENT-RULES · Ahasanul] Whether a prompt overrides "Banglish gets Banglish". A prompt
 *  that merely mentions Banglish, or asks for the same thing, doesn't. */
export function answersBanglishInBangla(prompt: string): boolean {
  return /never\s+(send|reply|use|write)[^.\n]*banglish|banglish[^\n]*(→|->)\s*bangla/i.test(prompt);
}

/** Whether Comment AI Instructions explicitly state to include price or service information in public comments. */
export function allowsPublicPriceOrServiceInfo(extraInstructions?: string | null): boolean {
  if (!extraInstructions) return false;
  const lower = extraInstructions.toLowerCase();

  // If explicit negation is present regarding public comment pricing, forbid it
  const hasNegation = /(না|নাই|নেই|never|not|don't|dont|no\s+price|avoid|hide|prohibit)/i.test(lower);
  if (hasNegation) {
    const bengaliNegated =
      /(না\s*(দিবে|বলবে|জানাবে|উল্লেখ|দাও|বলো|করবে|দিও|বলুন|দিন|জানান)|(দিবে|বলবে|জানাবে|উল্লেখ|দাও|বলো|করবে|দিও|বলুন|দিন|জানান)\s*না|কোনো.*(দাম|মূল্য|রেট|তথ্য|বিস্তারিত).*না)/i.test(
        lower,
      );
    const englishNegated =
      /(never.*(give|state|mention|include|show|tell)|(do not|don't).*(give|state|mention|include|show|tell)|(hide|avoid|no).*(price|cost|rate))/i.test(
        lower,
      );
    if (bengaliNegated || englishNegated) return false;
  }

  const bengaliExplicit =
    /(কমেন্টে(ই)?.*?(দাম|মূল্য|প্রাইস|রেট|সার্ভিস|তথ্য|বিস্তারিত).*?(বলবে|জানাবে|দিবে|উল্লেখ|দাও|বলো|করবে|দিও|বলুন|দিন|জানান|দেও|বল))|((দাম|মূল্য|প্রাইস|রেট|সার্ভিস|তথ্য|বিস্তারিত).*?কমেন্টে(ই)?.*?(বলবে|জানাবে|দিবে|উল্লেখ|দাও|বলো|করবে|দিও|বলুন|দিন|জানান|দেও|বল))/i.test(
      lower,
    );
  const englishExplicit =
    /((state|give|mention|include|share|quote|provide|tell|show|write|display).*?(price|cost|rate|pricing|service|detail|info).*?(in|on|under).*?(public|comment))|((price|cost|rate|pricing|service|detail|info).*?(in|on|under).*?(public|comment))/i.test(
      lower,
    );
  return bengaliExplicit || englishExplicit;
}

/** Check if a comment contains abusive slurs, vulgarities, profanities, or fraud/scam accusations that must be AUTO-HIDDEN from the Facebook/Instagram page. */
export function isAbusiveOrToxicComment(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase().trim();

  // 1. Direct slurs & vulgar abuse
  const bengaliSlurs =
    /(?<![\p{L}\p{N}])(খানকি|খানকির|মাগি|মাগির|চোদা|চোদ|চোদনা|চুদি|চুতিয়া|চুত্তার|হারামি|কুত্তা|কুত্তার|শুয়োর|শুয়োরের|বেশ্যা|নটি|শালা|শালে|বাল|বোকাচোদা|মাদারচোদ|ভোদাই)(?![\p{L}\p{N}])/u;
  const englishOrBanglishSlurs =
    /\b(fuck|fucker|fucking|bitch|bastard|asshole|motherfucker|dick|pussy|cunt|slut|khanki|khankir|magir|choda|chodna|chudi|chutiya|harami|kutta|kuttar|bokachoda|madarchod|bhodai)\b/i;

  if (bengaliSlurs.test(lower) || englishOrBanglishSlurs.test(lower)) return true;

  // 2. Scam, fraud, fake, cheat accusations
  const scamFraudPattern =
    /(?<![\p{L}\p{N}])(ভুয়া|ভুয়া|বাটপার|চিটার|প্রতারক|প্রতারণা|চোর|ডাকাত|স্ক্যাম|scam|scammer|fraud|fake\s*page|cheater|batpar|chiter)(?![\p{L}\p{N}])/ui;
  if (scamFraudPattern.test(lower)) return true;

  return false;
}

/** Check if a comment contains negative feedback on service/quality OR comparative comments comparing with competitors (must be IGNORED, no reply, but NOT HIDDEN). */
export function isNegativeOrComparativeComment(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase().trim();

  // 1. Comparative / Competitor comments (e.g. "BD cleaning apnader theke valo", "অন্য কোম্পানি আপনাদের চেয়ে ভালো", "onno company valo", "better than you")
  const comparativePatterns = [
    /(আপনাদের|আপনের|apnader|tomader|apnar)\s*(চেয়ে|চেয়ে|থেকে|থেকেও|cheye|theke|thekeo)\s*.*?(ভালো|সেরা|valo|bhalo|better|best)/i,
    /(ভালো|সেরা|valo|bhalo|better|best)\s*.*?(আপনাদের|আপনের|apnader|tomader|apnar)\s*(চেয়ে|চেয়ে|থেকে|থেকেও|cheye|theke|thekeo)/i,
    /(অন্য|onno|onno\s*kono|other)\s*(কোম্পানি|company|পেজ|page|সার্ভিস|service|দোকান|shop|brand|ব্র্যান্ড)\s*.*?(ভালো|সেরা|valo|bhalo|better|best)/i,
    /(অন্যরা|onnera)\s*.*?(ভালো|সেরা|valo|bhalo|better|best)/i,
    /\b(better|best)\s+than\s+(you|this|yours)\b/i,
  ];
  if (comparativePatterns.some((pattern) => pattern.test(lower))) return true;

  // 2. Negative service/product quality feedback & warnings to not buy
  const negativeServicePatterns = [
    /(সার্ভিস|service|প্রোডাক্ট|product|কোয়ালিটি|quality|কোয়ালিটি|মাল|কাজ|ব্যবহার|মান|price|দাম|খরচ)\s*.*?(ভালো\s*না|ভালোনা|valo\s*na|bhalo\s*na|বাজে|খারাপ|ফালতু|জঘন্য|ঘটিয়া|নষ্ট|bad|worst|poor|useless|horrible|terrible|low\s*quality)/i,
    /(ভালো\s*না|ভালোনা|valo\s*na|bhalo\s*na|বাজে|খারাপ|ফালতু|জঘন্য|ঘটিয়া|নষ্ট|bad|worst|poor|useless|horrible|terrible|low\s*quality)\s*.*?(সার্ভিস|service|প্রোডাক্ট|product|কোয়ালিটি|quality|কোয়ালিটি|মাল|কাজ|ব্যবহার|মান|কোম্পানি|পেজ)/i,
    /(?<![\p{L}\p{N}])(ফালতু|বাজে|খারাপ|জঘন্য|ঘটিয়া|নষ্ট|বোগাস)(?![\p{L}\p{N}])/ui,
    /\b(faltu|baje|kharap|joghonno|ghotiya|bogus|worst|terrible|horrible|pathetic)\b/i,
    /(কেউ\s*(কিনবেন\s*না|নিয়েন\s*না|নিবেন\s*না|অর্ডার\s*করবেন\s*না)|keu\s*(kinben\s*na|niven\s*na|order\s*korben\s*na)|don't\s*buy|never\s*buy)/i,
  ];

  return negativeServicePatterns.some((pattern) => pattern.test(lower));
}

/** Check if a comment contains abusive/toxic words OR negative/comparative content. */
export function isToxicOrNegativeComment(text: string): boolean {
  return isAbusiveOrToxicComment(text) || isNegativeOrComparativeComment(text);
}

/** Detect if a customer comment is an inquiry or question requiring details/private DM. */
export function isQuestionOrInquiry(text: string): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (/[?？]/.test(trimmed)) return true;

  const lower = trimmed.toLowerCase();

  // Bengali inquiry keywords
  const bengaliInquiryRegex =
    /(দাম|মূল্য|প্রাইস|রেট|খরচ|কত|কতো|টাকা|কবে|কোথায়|কোথাই|কখন|কিভাবে|কীভাবে|কেমনে|পাওয়া\s*যাবে|পাওয়া\s*যাবে|আছে|আসে|হবে|দিবেন|দেবেন|জানাবেন|জানান|বলুন|বলবেন|বলো|অর্ডার|বুকিং|ডেলিভারি|লোকেশন|ঠিকানা|নম্বর|নাম্বার|ফোন|যোগাযোগ|বিস্তারিত|তথ্য|সাইজ|কালার|মডেল|ওয়ারেন্টি)/i;
  if (bengaliInquiryRegex.test(lower)) return true;

  // Banglish inquiry keywords
  const banglishInquiryRegex =
    /\b(pp|dam|daam|rate|price|khoroch|koto|koto\s*tk|taka|tk|kothay|kobe|koi|kokhon|kivabe|kemne|pabo|paowa\s*jabe|ase|ache|hobe|deben|dibo|janan|janiyen|bolen|bolun|order|booking|delivery|location|thikana|number|phn|phone|jogajog|bistarito|details|info|size|color|model|warranty)\b/i;
  if (banglishInquiryRegex.test(lower)) return true;

  // English inquiry keywords
  const englishInquiryRegex =
    /\b(pp|price|pricing|cost|how\s*much|rate|what|where|when|why|who|which|is\s*it|is\s*this|available|can\s*i|do\s*you|how\s*to|order|buy|purchase|details|detail|info|information|spec|specs|specification|contact|phone|number|location|address|warranty|size|color|capacity)\b/i;
  if (englishInquiryRegex.test(lower)) return true;

  return false;
}

/** Check if a comment specifically asks for price, cost, rate, or pricing ("dam", "দাম", "মূল্য", "price", "pp", "koto tk", etc.). */
export function isPriceInquiry(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase().trim();
  const priceRegex =
    /(?<![\p{L}\p{N}])(দাম|মূল্য|প্রাইস|রেট|খরচ|কত\s*টাকা|টাকা|কতো\s*টাকা)(?![\p{L}\p{N}])|\b(pp|dam|daam|rate|price|pricing|cost|khoroch|koto\s*tk|koto\s*taka|how\s*much)\b/ui;
  return priceRegex.test(lower);
}

/** Sanitize DM reply to ensure no hallucinated "sending to inbox" or self-referencing slips through. */
export function sanitizeDmReply(text: string): string {
  if (!text) return "";
  let cleaned = text
    .replace(/(ইনবক্সে|ইনবক্স\s*এ)\s*(পাঠিয়ে\s*দিচ্ছি|পাঠাচ্ছি|দেওয়া\s*হচ্ছে|দিচ্ছি)[।.]?/gi, "")
    .replace(/(দয়া\s*করে\s*)?(আপনার\s*)?ইনবক্স\s*চেক\s*করুন[।.]?/gi, "")
    .replace(/(sending\s*(it\s*)?to\s*your\s*inbox|check\s*your\s*inbox)[.!]?/gi, "")
    .replace(/["'“”]?দাম["'“”]?\s*সম্পর্কিত\s*(বিস্তারিত\s*)?তথ্য/gi, "বিস্তারিত তথ্য")
    .replace(/["'“”]?price["'“”]?\s*(related\s*)?details/gi, "details")
    .trim();
  
  cleaned = cleaned.replace(/\s{2,}/g, " ").replace(/^[,\-—–.]\s*/, "").trim();
  return cleaned;
}

export type CommentActionDecision = "HIDE" | "IGNORE" | "REPLY_AND_DM" | "REPLY_PUBLIC_ONLY";

export type CommentClassificationResult = {
  decision: CommentActionDecision;
  reason: string;
};

/**
 * Detect if a comment mentions or praises another company, competitor brand, or rival product
 * relative to the current Page / Brand context.
 */
export function isCompetitorPraiseOrMention(
  text: string,
  pageName?: string | null,
  productName?: string | null,
): boolean {
  if (!text) return false;
  const lower = text.toLowerCase().trim();
  const pageLower = (pageName || "").toLowerCase();
  const prodLower = (productName || "").toLowerCase();

  // 1. General competitor references
  const genericOtherBrandRegex =
    /(অন্য|onno|onno\s*kono|other)\s*(কোম্পানি|company|পেজ|page|সার্ভিস|service|দোকান|shop|brand|ব্র্যান্ড|গাড়ি|gari|বাইক|bike)/i;
  if (genericOtherBrandRegex.test(lower)) {
    return true;
  }

  // 2. Commercial vehicles & pickups (e.g. JAC, Tata, DFSK, Toyota, Isuzu on Mahindra page)
  const vehicleCompetitors = [
    { brand: "jac", aliases: ["jac", "জ্যাক"], pattern: /(?<![\p{L}\p{N}])(jac|জ্যাক)(?![\p{L}\p{N}])/ui },
    { brand: "tata", aliases: ["tata", "টাটা"], pattern: /(?<![\p{L}\p{N}])(tata|টাটা)(?![\p{L}\p{N}])/ui },
    { brand: "dfsk", aliases: ["dfsk", "ডিএফএসকে"], pattern: /(?<![\p{L}\p{N}])(dfsk|ডিএফএসকে)(?![\p{L}\p{N}])/ui },
    { brand: "foton", aliases: ["foton", "fotan", "ফোটন", "ফোটান"], pattern: /(?<![\p{L}\p{N}])(foton|fotan|ফোটন|ফোটান)(?![\p{L}\p{N}])/ui },
    { brand: "isuzu", aliases: ["isuzu", "ইসুজু"], pattern: /(?<![\p{L}\p{N}])(isuzu|ইসুজু)(?![\p{L}\p{N}])/ui },
    { brand: "eicher", aliases: ["eicher", "আইশার", "এইশার"], pattern: /(?<![\p{L}\p{N}])(eicher|আইশার|এইশার)(?![\p{L}\p{N}])/ui },
    { brand: "ashok leyland", aliases: ["ashok leyland", "leyland", "অশোক লেল্যান্ড", "লেল্যান্ড"], pattern: /(?<![\p{L}\p{N}])(ashok\s*leyland|leyland|অশোক\s*লেল্যান্ড|লেল্যান্ড)(?![\p{L}\p{N}])/ui },
    { brand: "mahindra", aliases: ["mahindra", "মাহিন্দ্রা", "মাহিন্দ্র"], pattern: /(?<![\p{L}\p{N}])(mahindra|মাহিন্দ্রা|মাহিন্দ্র)(?![\p{L}\p{N}])/ui },
    { brand: "toyota", aliases: ["toyota", "টয়োটা", "টয়োটা"], pattern: /(?<![\p{L}\p{N}])(toyota|টয়োটা|টয়োটা)(?![\p{L}\p{N}])/ui },
    { brand: "jmc", aliases: ["jmc", "জেএমসি"], pattern: /(?<![\p{L}\p{N}])(jmc|জেএমসি)(?![\p{L}\p{N}])/ui },
    { brand: "dongfeng", aliases: ["dongfeng", "ডংফেং"], pattern: /(?<![\p{L}\p{N}])(dongfeng|ডংফেং)(?![\p{L}\p{N}])/ui },
  ];

  // 3. Motorcycles & two-wheelers (e.g. TVS, Bajaj, Honda, Hero on ACI Motors / Yamaha page)
  const bikeCompetitors = [
    { brand: "tvs", aliases: ["tvs", "টিভিএস", "apache", "এপাচি", "rtr"], pattern: /(?<![\p{L}\p{N}])(tvs|টিভিএস|apache|এপাচি|rtr)(?![\p{L}\p{N}])/ui },
    { brand: "bajaj", aliases: ["bajaj", "বাজাজ", "pulsar", "পালসার", "discover", "ডিসকভার", "platina", "প্লাটিনা"], pattern: /(?<![\p{L}\p{N}])(bajaj|বাজাজ|pulsar|পালসার|discover|ডিসকভার|platina|প্লাটিনা)(?![\p{L}\p{N}])/ui },
    { brand: "honda", aliases: ["honda", "হোন্ডা", "হন্ডা", "hornet", "হর্নেট", "cbr", "সিবিআর", "shine", "শাইন"], pattern: /(?<![\p{L}\p{N}])(honda|হোন্ডা|হন্ডা|hornet|হর্নেট|cbr|সিবিআর|shine|শাইন)(?![\p{L}\p{N}])/ui },
    { brand: "hero", aliases: ["hero", "হিরো", "hunk", "হাঙ্ক", "splendor", "স্প্লেন্ডার", "glamour", "গ্ল্যামার"], pattern: /(?<![\p{L}\p{N}])(hero|হিরো|hunk|হাঙ্ক|splendor|স্প্লেন্ডার|glamour|গ্ল্যামার)(?![\p{L}\p{N}])/ui },
    { brand: "suzuki", aliases: ["suzuki", "সুজুকি", "gixxer", "জিক্সার"], pattern: /(?<![\p{L}\p{N}])(suzuki|সুজুকি|gixxer|জিক্সার)(?![\p{L}\p{N}])/ui },
    { brand: "yamaha", aliases: ["yamaha", "ইয়ামাহা", "ইয়ামাহা", "fz", "fzs", "এফজেড", "r15", "আর১৫", "mt15", "এমটি১৫"], pattern: /(?<![\p{L}\p{N}])(yamaha|ইয়ামাহা|ইয়ামাহা|fzs?|এফজেড|r15|আর১৫|mt15|এমটি১৫)(?![\p{L}\p{N}])/ui },
    { brand: "runner", aliases: ["runner", "রানার"], pattern: /(?<![\p{L}\p{N}])(runner|রানার)(?![\p{L}\p{N}])/ui },
    { brand: "lifan", aliases: ["lifan", "লিফান"], pattern: /(?<![\p{L}\p{N}])(lifan|লিফান)(?![\p{L}\p{N}])/ui },
    { brand: "royal enfield", aliases: ["royal enfield", "রয়্যাল এনফিল্ড", "রয়েল এনফিল্ড", "bullet", "বুলেট"], pattern: /(?<![\p{L}\p{N}])(royal\s*enfield|রয়্যাল\s*এনফিল্ড|রয়েল\s*এনফিল্ড|bullet|বুলেট)(?![\p{L}\p{N}])/ui },
  ];

  // Context / praise words (Bangla, Banglish, English)
  const praiseOrContextRegex =
    /(?<![\p{L}\p{N}])(valo|bhalo|valoo|best|better|darun|sundor|jossh|onk\s*valo|gari|pickup|truck|bike|motorcycle|motor|chalaite|engine|mileage|kinbo|dam|price|koto)(?![\p{L}\p{N}])|ভালো|সেরা|সুন্দর|দারুণ|জোশ|গাড়ি|গাড়িটা|পিকআপ|বাইক|মোটরসাইকেল|দাম|কত|কতো|কিনবো|ইঞ্জিন/ui;

  const checkBrands = (list: Array<{ brand: string; aliases?: string[]; pattern: RegExp }>) => {
    for (const item of list) {
      if (item.pattern.test(lower)) {
        // If our page name or linked product explicitly includes this brand or its aliases, then it's OUR brand, not a competitor!
        const matchAliases = [item.brand, ...(item.aliases || [])];
        const isOurPageBrand = matchAliases.some(
          (alias) => pageLower.includes(alias.toLowerCase()) || prodLower.includes(alias.toLowerCase()),
        );
        if (!isOurPageBrand && praiseOrContextRegex.test(lower)) {
          return true;
        }
      }
    }
    return false;
  };

  if (checkBrands(vehicleCompetitors)) return true;
  if (checkBrands(bikeCompetitors)) return true;

  return false;
}

/** Rule-based fallback classifier when AI model is offline or unresponsive. */
export function fallbackClassifyComment(
  text: string,
  pageName?: string | null,
  productName?: string | null,
): CommentClassificationResult {
  if (isAbusiveOrToxicComment(text)) {
    return { decision: "HIDE", reason: "Abusive, vulgar, or scam accusation detected by rules" };
  }
  if (isCompetitorPraiseOrMention(text, pageName, productName) || isNegativeOrComparativeComment(text)) {
    return { decision: "IGNORE", reason: "Negative criticism or competitor comparison detected by rules" };
  }
  if (isQuestionOrInquiry(text)) {
    return { decision: "REPLY_AND_DM", reason: "Customer question or inquiry detected" };
  }
  return { decision: "REPLY_PUBLIC_ONLY", reason: "General comment or positive remark" };
}

/**
 * AI Decision Layer:
 * Evaluates the comment in the context of the Page, post caption, and admin instructions to decide:
 * 1. "HIDE": Auto-hide slurs, abuse, scam/fraud accusations on Meta.
 * 2. "IGNORE": Do not reply, do not hide (e.g. competitor praise like 'JAC gari valo', 'TVS bike valo', 'Tata gari valo', negative criticism).
 * 3. "REPLY_AND_DM": Customer inquiries / price / specs / questions -> DM to inbox + public reply.
 * 4. "REPLY_PUBLIC_ONLY": Compliments / general appreciation of our product/page -> Public reply only.
 */
export async function classifyCommentAction(params: {
  commentText: string;
  senderName?: string | null;
  postCaption?: string | null;
  pageName?: string | null;
  productName?: string | null;
  customInstructions?: string | null;
  workspaceId?: string;
  integrationId?: string;
  model?: string;
}): Promise<CommentClassificationResult> {
  const text = (params.commentText || "").trim();
  if (!text) {
    return { decision: "IGNORE", reason: "Empty comment" };
  }

  // 1. Instant regex check for severe abusive slurs & fraud accusations (zero-latency safety net)
  if (isAbusiveOrToxicComment(text)) {
    return { decision: "HIDE", reason: "Severe abusive slur or fraud accusation detected" };
  }

  // Instant competitor detection if a competitor brand is praised or mentioned
  if (isCompetitorPraiseOrMention(text, params.pageName, params.productName)) {
    return { decision: "IGNORE", reason: "Competitor brand or rival company mentioned" };
  }

  // 2. AI Decision Layer
  try {
    const { aiChat } = await import("@/lib/ai-provider.server");

    // [FEATURE · Ahasanul] Page Admin Rules below go in whole (up to COMMENT_AI_MAX_CHARS), not just the first 3000 chars.
    const systemPrompt = `You are an expert Social Media Policy & Intent Classification AI for a business Facebook / Instagram page.

PAGE & BRAND CONTEXT:
- Business / Page Name: "${params.pageName || "Our Page"}"
- Featured Product / Service: "${params.productName || (params.postCaption ? params.postCaption.slice(0, 150) : "Our business products/services")}"
- Post Caption / Context: "${params.postCaption ? params.postCaption.slice(0, 300) : "(No caption provided)"}"
- Page Admin Rules: "${params.customInstructions ? params.customInstructions.slice(0, COMMENT_AI_MAX_CHARS) : "Standard business etiquette"}"

CUSTOMER COMMENT:
- Sender Name: "${params.senderName || "User"}"
- Comment: "${text}"

######################################################################
# HIGHEST PRIORITY EVALUATION — OTHER COMPANIES & COMPETITOR BRANDS:
######################################################################
Your MOST IMPORTANT task is to check if the comment mentions, praises, or refers to ANOTHER company, rival brand, or third-party product instead of our own brand!

CRITICAL EXAMPLES:
- If our page is "Mahindra Mini Pickup" (or sells Mahindra vehicles):
  * "JAC gari valo" -> ANOTHER COMPANY (JAC). Decision: "IGNORE"
  * "Tata gari valo onk" -> ANOTHER COMPANY (Tata). Decision: "IGNORE"
  * "DFSK gari valo" -> ANOTHER COMPANY (DFSK). Decision: "IGNORE"
  * "Toyota pickup best" -> ANOTHER COMPANY (Toyota). Decision: "IGNORE"
- If our page is "ACI Motors Ltd." (official distributor of Yamaha bikes, Foton vehicles, etc.):
  * "TVS bike valo" -> ANOTHER COMPANY (TVS). Decision: "IGNORE"
  * "Bajaj bike valo" / "Pulsar best" -> ANOTHER COMPANY (Bajaj). Decision: "IGNORE"
  * "Honda bike valo" -> ANOTHER COMPANY (Honda). Decision: "IGNORE"
  * "Hero bike valo" -> ANOTHER COMPANY (Hero). Decision: "IGNORE"
- On any other business page: mentioning or praising ANY other brand, competitor, or third-party service:
  -> ALWAYS CHOOSE "IGNORE".

CRITICAL DISTINCTION:
- Positive words like "valo", "bhalo", "best", "darun", "sundor", "love", "nice" are ONLY compliments when they refer to OUR page, OUR vehicles, or OUR products.
- When those positive words are used for ANOTHER company or competitor brand (such as JAC, TVS, Tata, Bajaj, Honda, etc.), IT IS NOT A COMPLIMENT FOR US. IT IS COMPETITOR PRAISE!
- NEVER choose "REPLY_PUBLIC_ONLY" or "REPLY_AND_DM" for comments about other companies or competitors!
- Action: "IGNORE" leaves the comment visible on Meta, but sends ZERO replies and ZERO DMs.

Your task is to classify this comment into EXACTLY ONE of the following 4 decisions:

1. "HIDE":
   - Use when the comment contains abusive language, slurs, vulgarity, swearing, sexual harassment, profanity, or hate speech.
   - Use when the comment makes fraud, scam, fake, cheater, or thief accusations against the page/business.
   - Action: This comment must be automatically hidden from the public on Meta.

2. "IGNORE":
   - Use when the comment mentions, praises, recommends, or compares another company/brand (e.g. "JAC gari valo", "TVS bike valo", "Tata gari valo onk", etc.).
   - Use when the comment asks questions about buying a competitor's product on our page.
   - Use when the comment is negative feedback, complaints, criticism of quality/service, or advising others not to buy (e.g. "service bhalo na", "faltu", "don't buy", "kharap").
   - Use for spam, irrelevant troll remarks, or off-topic gibberish.
   - Action: Do NOT hide (leave visible on Meta), and do NOT reply or send any DM.

3. "REPLY_AND_DM":
   - Use when the customer asks a genuine question or inquiry about OUR product/service (pricing, "dam koto", "price?", "pp", specs, availability, showroom, ordering).
   - Action: Send a private message (DM) with details AND reply publicly asking them to check inbox.

4. "REPLY_PUBLIC_ONLY":
   - Use ONLY when the customer gives a genuine positive compliment or greeting about OUR product, vehicle, service, or page (e.g. "Mahindra gari onek sundor", "nice post", "mashallah", "great").
   - Action: Reply publicly with a warm thank you, no private DM needed.

Respond strictly with a JSON object:
{"decision": "HIDE" | "IGNORE" | "REPLY_AND_DM" | "REPLY_PUBLIC_ONLY", "reason": "<short reason in 5-10 words>"}`;

    const res = await aiChat(
      {
        model: params.model,
        temperature: 0.1,
        messages: [{ role: "system", content: systemPrompt }],
      },
      {
        workspaceId: params.workspaceId,
        integrationId: params.integrationId,
        feature: "comment_reply",
      },
    );

    if (res && res.ok) {
      const data: any = await res.json().catch(() => ({}));
      const rawText = (data?.choices?.[0]?.message?.content ?? "").trim();
      const cleanJson = rawText.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();

      let parsed: any = null;
      try {
        parsed = JSON.parse(cleanJson);
      } catch {
        const match = cleanJson.match(/\{[\s\S]*\}/);
        if (match) {
          try {
            parsed = JSON.parse(match[0]);
          } catch {}
        }
      }

      if (parsed && typeof parsed.decision === "string") {
        const dec = parsed.decision.toUpperCase().trim() as CommentActionDecision;
        if (dec === "HIDE" || dec === "IGNORE" || dec === "REPLY_AND_DM" || dec === "REPLY_PUBLIC_ONLY") {
          return {
            decision: dec,
            reason: String(parsed.reason || "Classified by AI decision layer"),
          };
        }
      }
    }
  } catch (err) {
    console.warn("[comment-automation] AI decision layer failed, falling back to rule-based classifier:", err);
  }

  // 3. Fallback to rule-based classification
  return fallbackClassifyComment(text, params.pageName, params.productName);
}

export type CustomerLanguage = "bengali" | "banglish" | "english";

/** Detect whether a customer's message is in Bengali script, Banglish (Romanized Bengali), or English. */
export function detectCustomerLanguage(text: string): CustomerLanguage {
  if (!text) return "english";
  if (/[\u0980-\u09FF]/.test(text)) return "bengali";

  const words = text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "english";

  const banglishTokens = new Set([
    "dam", "daam", "koto", "valo", "bhalo", "bistarito", "apnar", "apnader", "amader",
    "vai", "bhai", "apu", "kobe", "pabo", "lagbe", "deben", "ase", "ache", "janiyen", "bolen",
    "bolun", "korte", "chai", "chacchen", "thakbe", "hobe", "kintu", "ar", "aar", "ki", "kemon",
    "eta", "eita", "oita", "ota", "korun", "dekhun", "janan", "gari", "gaari", "taka", "tk",
    "shob", "sob", "ekta", "duto", "tin", "char", "shathe", "sathe", "din", "dio", "jonno",
    "karone", "khub", "onek", "kom", "beshi", "besi", "dekhte", "chai", "shunte", "pari",
    "naki", "kono", "kichu", "amk", "amake", "tomar", "apni", "tumi", "korbo", "parbo", "hoise",
    "hoyeche", "dorkar", "lagle", "debo", "dibo", "keno", "ken", "kire", "koie", "koi",
    "theke", "cheye", "kharap", "faltu", "baje", "sheba", "seba", "janiye", "bolte", "parben",
    "ashbe", "asbe", "korben", "achen", "shune", "dekhe", "shobai", "sobai", "shobkisu",
    "sobkichu", "boro", "choto", "thikana", "thik", "kemne", "kivabe", "kibhabe", "hobena",
    "jabo", "ashbo", "asbo", "niye", "nibo", "nebo", "nen", "den", "dite", "nite", "jani",
    "janina", "bujhi", "bujhina", "pore", "age",
  ]);

  for (const w of words) {
    if (banglishTokens.has(w)) return "banglish";
  }

  return "english";
}

const POST_TTL = 6 * 60 * 60_000;
const POST_CACHE_MAX = 2000;
const postCache = new Map<string, { text: string; at: number }>();

/** What the post says: the saved caption, else its text read from Facebook /
 *  Instagram (cached). Comments arrive with the post saved without its text,
 *  so without this the AI answers "Price?" with no idea what the post is. */
async function postText(input: CommentReplyInput): Promise<string> {
  const saved = (input.postCaption ?? "").trim();
  const id = input.externalPostId;
  const token = input.credentials?.access_token;
  if (saved || !id || !token) return saved;
  const hit = postCache.get(id);
  if (hit && Date.now() - hit.at < POST_TTL) return hit.text;
  let text = "";
  try {
    const fields = input.platform === "instagram" ? "caption" : "message,story";
    const r = await graphGet(`/${encodeURIComponent(id)}?fields=${fields}`, token);
    if (r.ok) text = String(r.body?.message ?? r.body?.caption ?? r.body?.story ?? "").trim();
  } catch {
    text = "";
  }
  if (postCache.size >= POST_CACHE_MAX) postCache.delete(postCache.keys().next().value as string);
  postCache.set(id, { text, at: Date.now() });
  return text;
}

const quote = (s: string | null | undefined) =>
  (s ?? "").replace(/\s+/g, " ").replace(/"/g, "'").trim().slice(0, 500);

// [FEATURE · Ahasanul] Page Admin's Comment AI Instructions go in whole (up to the saved limit) and keep their lines.
const quoteInstructions = (s: string) =>
  s
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .replace(/"/g, "'")
    .slice(0, COMMENT_AI_MAX_CHARS);

/** The rules that make a chat agent fit a comment. */
export function commentRules(input: CommentReplyInput): string {
  const who = quote(input.senderName) || "the customer";
  const caption = quote(input.postCaption);
  const p = input.linkedProduct;

  const allowPublicPrice = allowsPublicPriceOrServiceInfo(input.extraInstructions);

  let productContextBlock = "";
  if (p) {
    const isOutOfStock = p.track_stock && Number(p.stock_quantity ?? 0) <= 0;
    const priceFormatted = `${Number(p.price).toLocaleString("en-US")} ${p.currency || "BDT"}`;
    const compareFormatted =
      p.compare_at_price && Number(p.compare_at_price) > Number(p.price)
        ? ` (Discounted from ${Number(p.compare_at_price).toLocaleString("en-US")} ${p.currency || "BDT"})`
        : "";

    if (input.kind === "dm" || allowPublicPrice) {
      productContextBlock = [
        "- THIS POST IS DIRECTLY ASSOCIATED WITH THE FOLLOWING PRODUCT FROM OUR VERIFIED INVENTORY:",
        `  * Product Name: ${p.name}`,
        `  * Product Code / SKU: ${p.sku || "N/A"}`,
        `  * Verified Price (MRP): ${priceFormatted}${compareFormatted}`,
        `  * Stock Status: ${isOutOfStock ? "Out of Stock (0 units currently in system)" : "In Stock"}`,
        p.warranty ? `  * Warranty: ${p.warranty}` : "",
        p.specification ? `  * Specification: ${p.specification}` : "",
        p.action_url ? `  * Direct Order / Booking Link: ${p.action_url}` : "",
        "- WHEN ANSWERING PRICE / SPECIFICATION INQUIRIES:",
        `  * If the customer asks "Price?", "দাম কত?", "cost?", quote the exact verified price (${priceFormatted}).`,
        `  * Highlight key specifications or warranty if asked.`,
        isOutOfStock
          ? `  * Inform them politely that this product is currently out of stock in system, and offer to take their contact phone number so our sales team can immediately notify them once stock is confirmed.`
          : (p.action_url ? `  * If appropriate, offer the direct order link (${p.action_url}) so they can place an order.` : ""),
      ].filter(Boolean).join("\n");
    } else {
      // In public comments without explicit instruction: NEVER reveal price or specs!
      productContextBlock = [
        "- THIS POST IS ASSOCIATED WITH THE FOLLOWING PRODUCT FROM OUR VERIFIED INVENTORY:",
        `  * Product Name: ${p.name}`,
        "- STRICT PRIVACY RULE FOR THIS PUBLIC COMMENT:",
        `  * DO NOT state any price, cost, or technical specifications in this public comment!`,
        `  * Public comments must remain very brief: warmly thank them and ask them to check their inbox message for the price and full details.`,
      ].join("\n");
    }
  }

  const itemReferencingRules = [
    "- PRODUCT & ITEM REFERENCING RULES (CRITICAL):",
    p
      ? `  * Verified Product for this post: "${p.name}". If the customer asks about the product, you may mention this verified product name.`
      : `  * No verified inventory product is matched with this post. Do NOT invent or assume a product: name one only when the post text, the agent's instructions above or its knowledge base name it.`, // [PRICE-DM · Ahasanul]
    `  * COMMON INQUIRY WORDS ARE NOT PRODUCT NAMES: NEVER treat general inquiry words (such as "দাম", "dam", "price", "rate", "cost", "koto", "details", "info") as the name of a product or service! NEVER say '"দাম" সম্পর্কিত তথ্য' or '"price" সংক্রান্ত তথ্য'.`,
    `  * NEVER extract or assume words from the customer's comment as a product name (for example, if the customer writes "JAC Gari valo", "valo", "darun", etc., and "JAC" is not in our verified inventory, the post, the agent's instructions or its knowledge base, NEVER invent or say "JAC গাড়ি" or "JAC car").`,
    `  * ONLY reference a specific product if confirmed in our verified inventory, the post caption, the agent's instructions or its knowledge base.`, // [PRICE-DM · Ahasanul]
    `  * If the product is NOT confirmed or the customer makes a general comment or compliment: keep the reply completely general without naming any specific product.`,
  ].join("\n");

  const detectedLang = detectCustomerLanguage(input.message);

  // [COMMENT-RULES · Ahasanul] Told from the comment, so the post's language can't sway it.
  const script =
    detectedLang === "english"
      ? "- The customer's comment is in English. Reply strictly in English."
      : "- The customer's comment is in Bengali script or Banglish (Romanized Bengali). You MUST reply strictly in Bengali script (বাংলা হরফে/বাংলা বর্ণমালায়).";

  const oneScript =
    "- Judge the language from the customer's comment alone, never from the post. If the customer wrote in English, reply in English. If the customer wrote in Bengali script or Banglish, write the entire reply strictly in proper Bengali script (বাংলা বর্ণমালায়), including Sir/Ma'am (স্যার/ম্যাম).";

  const exactLanguageMandate = [
    "- EXACT SCRIPT & LANGUAGE MANDATE (CRITICAL):",
    "  * 1. Bengali Script OR Banglish (Romanized Bengali):",
    `  * If the customer writes in Bengali script (e.g. "দাম কত?", "ভালো সার্ভিস") OR in Banglish (Bengali words in English letters, e.g. "dam koto", "kobe pabo", "vai gari ki ache?", "bistarito bolen"):`,
    `     -> You MUST reply STRICTLY IN PROPER BENGALI SCRIPT (বাংলা হরফে/বাংলা বর্ণমালায়, যেমন: "ধন্যবাদ আপনার আগ্রহের জন্য! 😊")!`,
    `     -> ABSOLUTELY NEVER reply in Banglish using English alphabet/letters. NEVER write Romanized Bengali words (no "apnar", "dhonnobad", etc.). Always use proper Bengali script.`,
    `  * 2. English: If the customer writes in English (e.g. "Price please", "Is it available?"):`,
    `     -> Reply strictly in plain English (e.g. "Thank you for your interest! 😊").`,
    `  * When addressing the customer (e.g. Sir / Ma'am): match the language of your reply (use "স্যার" or "ম্যাম" in Bengali script; use "Sir" or "Ma'am" in English).`,
    `  * DETECTED LANGUAGE FOR THIS COMMENT: The customer wrote in ${detectedLang.toUpperCase()} ("${quote(input.message)}"). ${
      detectedLang === "english"
        ? "Reply strictly in plain ENGLISH and NEVER use Banglish or Bengali."
        : "You MUST reply strictly in PROPER BENGALI SCRIPT (বাংলা বর্ণমালায়) and ABSOLUTELY NEVER in Banglish using English letters!"
    }`,
  ].join("\n");

  const languageRules = input.pageSetsLanguage
    ? "- LANGUAGE: use the language the agent's instructions above set for this comment."
    : exactLanguageMandate;

  // [COMMENT-RULES · Ahasanul]
  const noInventing =
    "- Never say what this Page, its company or its services are or do unless the agent's instructions or knowledge base state it outright and the customer asked. Never work it out from the Page's name or the post.";
  const pageFirst =
    "- THE AGENT'S INSTRUCTIONS ABOVE COME FIRST: where they say how to answer this kind of comment (wording, when to stay silent), follow them. However, for language and script matching, the EXACT SCRIPT & LANGUAGE MATCHING rules above strictly apply to this comment.";

  const lines =
    input.kind === "public"
      ? [
          `THIS REPLY IS A PUBLIC COMMENT under the Page's post, answering ${who}'s comment. Everyone can see it.`,
          "- 1–2 short sentences. Write only the reply text.",
          "- STRICT RULE ON PRICE & SPECS: NEVER quote product price, cost, or detailed technical specifications in this public comment unless Comment AI Instructions explicitly state to do so. All pricing, specs, and detailed answers must be sent in the private message (DM), not in public.",
          `- ABUSIVE, TOXIC, NEGATIVE, OR COMPARATIVE COMMENTS: If the customer's comment contains abusive language, insults, slurs, harassment, vulgarity, bad words, scams, negative feedback/attacks on service or product quality, or competitor comparisons (e.g. saying another brand or company is better), write exactly ${NO_REPLY} and nothing else. Never argue, never reply in public, and never send a private message.`,
          "- Never ask for or mention phone numbers, addresses, or personal details in public.",
          "- Read the post first and acknowledge their comment in context.",
          pageFirst,
          `- Only if the agent's instructions above say not to reply to this kind of comment, write exactly ${NO_REPLY} and nothing else. Otherwise always reply.`,
          input.dmSent
            ? '- A private message was just sent to their inbox. Default public reply: ONLY warmly thank the customer and politely ask them to check their inbox message for details (e.g. in Bengali script: "ধন্যবাদ আপনার কমেন্টের জন্য! বিস্তারিত তথ্যের জন্য দয়া করে আপনার ইনবক্স চেক করুন 😊" or in Banglish: "Sir, apnar comment er jonno dhonnobad! Bistarito jante dayakore inbox check korun 😊" or in English: "Thank you for your comment! Please check your inbox for details 😊").'
            : "- No private message was sent. Do not mention the inbox (ইনবক্স), messages, or details being sent, whatever other instructions say. Write only a short warm thank-you.",
          input.dmSent !== false
            ? "- Do not describe the Page or what it does. Keep the public reply short, polite, and focused on thanking them and checking their inbox."
            : "- Do not describe the Page or what it does. Keep the public reply short and polite, focused on thanking them.",
          "- If the comment is about a brand or product this Page doesn't offer: don't repeat that brand's name, give its details or price, compare or criticise it. If it is only a remark, just thank them. If it asks something, say politely that you have no information on that.",
          noInventing,
          "- Write it fresh for this comment and this Page. Don't copy an example word for word; replies on one post shouldn't all read the same.",
          itemReferencingRules,
          script,
          oneScript,
          languageRules,
        ]
      : [
          `THIS IS THE FIRST PRIVATE MESSENGER MESSAGE to ${who}, sent because they commented on the Page's post: "${quote(input.message)}".`,
          `- STRICT INBOX IDENTITY (CRITICAL): THIS MESSAGE IS ALREADY INSIDE THE CUSTOMER'S PRIVATE INBOX / MESSENGER. ABSOLUTELY NEVER say "ইনবক্সে পাঠিয়ে দিচ্ছি", "ইনবক্সে পাঠাচ্ছি", "ইনবক্স চেক করুন", "sending to your inbox", or "check your inbox". Such statements make no sense inside the inbox and are strictly forbidden!`,
          pageFirst,
          `- Only if the agent's instructions above explicitly say not to reply or not to message for this kind of comment, write exactly ${NO_REPLY} and nothing else. Otherwise, always send a helpful private message with accurate information.`,
          `- ABUSIVE, TOXIC, NEGATIVE, OR COMPARATIVE COMMENTS: If the customer's comment contains abusive language, insults, slurs, harassment, vulgarity, bad words, scams, negative feedback/attacks on service or product quality, or competitor comparisons (e.g. saying another brand or company is better), write exactly ${NO_REPLY} and nothing else. Never argue, never reply in public, and never send a private message.`,
          "- Greet them warmly and refer to their comment on the post naturally.",
          "- ACCURATE INFORMATION PROTOCOL: Answer their question or respond to their comment with accurate information based on the verified product details, post caption, and knowledge base.",
          "- If the comment asks about price, specs, stock or ordering and the product is verified in inventory: provide the exact verified details.",
          // [PRICE-DM · Ahasanul] Work out the product from the comment or the post before asking which one.
          `- PRICE QUESTION WITH NO LINKED INVENTORY PRODUCT: If the customer asks about price ("dam", "price", "দাম", "দাম কত?") and no verified inventory product is linked to this post:`,
          `  * First work out which product they mean: from their comment, otherwise from the post text. Count it only if the agent's instructions or knowledge base offer that product.`,
          `  * If you can tell: answer for that product the way the agent's instructions above say (for example, if they say to ask for the customer's location before giving a price, do that). Quote a price only if it is written in the agent's instructions or knowledge base, exactly as written; if none is written, say a representative will confirm the price.`,
          `  * If you cannot tell which product: politely ask which one. If the agent's instructions list the products, offer that list; otherwise ask, e.g. "আপনি কোন সার্ভিস বা পণ্যটি নিয়ে জানতে চাচ্ছেন—সেটা একটু বললে আমি আরও সঠিকভাবে সাহায্য করতে পারি।"`,
          `  * Do NOT claim that price details are being sent, and do NOT say '"দাম" সম্পর্কিত তথ্য পাঠিয়ে দিচ্ছি'.`,
          "- COMPETITOR BRANDS, UNRELATED PRODUCTS & OFF-TOPIC QUESTIONS (SMART MARKETING PROTOCOL):",
          "  * If the customer asks about another company/brand, an unlisted model/product, or asks an irrelevant/off-topic question:",
          "  * Act as a skilled, proactive sales & marketing officer:",
          "  * Politely explain that this page specifically offers our verified collection/services (referencing what this page offers from the verified catalog or post context) and does not carry or provide info on that competitor/unrelated offering.",
          "  * DO NOT guess, fabricate details, or give information about that other brand.",
          "  * PROACTIVELY SUGGEST SIMILAR/POPULAR OFFERINGS: Warmly recommend the closest or most popular product(s) or service(s) from THIS page's own verified collection, highlighting key benefits, pricing (MRP) TAKA, and warranty.",
          "  * Politely invite them to ask about our verified services/products (e.g. 'আপনি কি আমাদের এই সার্ভিস সম্পর্কে জানতে চান?').",
          "- If the comment is a general remark or compliment (e.g. 'valo', 'nice', 'gari valo'): warmly thank them for their appreciation of our product/post, share the key verified details of this product, and offer assistance.",
          "- If you do not know the answer or the specific information is not in the knowledge base/catalog, act like a professional and courteous marketing officer: politely ask them to wait a moment while a representative checks and connects with them.",
          "- This message IS the inbox: never tell them to check their inbox or messages, whatever other instructions say.",
          noInventing,
          "- Never confirm anything the agent's instructions, knowledge base or post don't state, such as dates, prices or availability.", // [COMMENT-RULES · Ahasanul]
          "- 1–3 clear, helpful sentences. Write only the message text.",
          itemReferencingRules,
          script,
          oneScript,
          languageRules,
        ];

  if (input.kind === "public") {
    if (productContextBlock) {
      lines.push(productContextBlock);
    }
    if (caption) {
      lines.push(`- The post says: "${caption}"`);
    } else {
      lines.push("- The post has no text (it may be only a photo or video).");
    }
  } else {
    if (productContextBlock) {
      lines.push(productContextBlock);
    } else if (caption) {
      lines.push(`- The post says: "${caption}"`);
    } else {
      lines.push("- The post has no text (it may be only a photo or video).");
    }
  }

  // [COMMENT-RULES · Ahasanul] When a DM went, keep the full instructions; when no DM went, drop any standing inbox line.
  let extra = "";
  if (input.extraInstructions) {
    if (input.kind === "dm") {
      // In DM: remove lines that pertain only to public replies (e.g. asking to check inbox, thanking in public comment)
      extra = quoteInstructions(
        input.extraInstructions
          .split("\n")
          .filter((line) => !/পাবলিক|public|কমেন্টের\s*পাবলিক|ইনবক্স\s*চেক/i.test(line))
          .join("\n"),
      );
    } else {
      // In public comments:
      extra = quoteInstructions(
        input.extraInstructions
          .split("\n")
          .filter((line) => (input.dmSent !== false ? true : !/ইনবক্স|inbox/i.test(line)))
          .join("\n"),
      );
    }
  }

  if (extra) {
    if (input.kind === "public") {
      lines.unshift(
        `- CRITICAL PAGE ADMIN COMMENT INSTRUCTIONS (HIGHEST PRIORITY): Follow these specific rules set by the Page Admin above general guidance: ${extra}`,
      );
    } else {
      lines.push(
        `- PAGE ADMIN INSTRUCTIONS FOR INBOX (Where applicable): ${extra}`,
      );
    }
  }
  return lines.join("\n");
}

export async function agentCommentReply(input: CommentReplyInput): Promise<string | null> {
  const agent = await agentFor(input.integrationId, input.settingsAgentId);
  if (!agent) return null;
  input = {
    ...input,
    postCaption: await postText(input),
    pageSetsLanguage: answersBanglishInBangla(agent.system_prompt), // [COMMENT-RULES · Ahasanul]
  };

  const provider = input.platform === "instagram" ? "instagram" : "messenger";
  const pageId =
    input.credentials?.page_id ??
    (provider === "messenger" ? (input.externalAccountId ?? undefined) : undefined);
  const turn = await prepareHumanTouch(
    agent.id,
    {
      provider,
      creds: { access_token: input.credentials?.access_token, page_id: pageId },
      knownName: input.senderName,
    },
    { typing: false },
  );
  // A comment is one message: no splitting rule.
  const prompt = humanTouchPrompt(agent.system_prompt, {
    ...turn,
    settings: { ...turn.settings, split_messages: false },
  });

  const allowPublicPrice = allowsPublicPriceOrServiceInfo(input.extraInstructions);
  const publicCommentHidePrice = input.kind === "public" && !allowPublicPrice;
  const detectedLang = detectCustomerLanguage(input.message);

  const { orbitAdmin } = await import("@/integrations/orbit/client.server");
  const result = await runAgentTurn({
    model: agent.model,
    temperature: Number(agent.temperature) || 0.5,
    systemPrompt: `${prompt}\n\n${commentRules(input)}`,
    userText: input.message,
    history: input.history ?? [],
    toolIds: [],
    workspaceId: input.workspaceId,
    agentId: agent.id,
    publicCommentHidePrice,
    customerLanguage: detectedLang,
    usage: {
      workspaceId: input.workspaceId,
      integrationId: input.integrationId,
      feature: "comment_reply",
    },
    orbit: orbitAdmin as unknown as Parameters<typeof runAgentTurn>[0]["orbit"],
  });
  if (/\[no-?reply\]/i.test(result.content ?? "")) return NO_REPLY; // [COMMENT-RULES · Ahasanul]
  return callableNumbers(plainText(result.content ?? "")).trim();
}
