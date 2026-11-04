// [HUMAN-TOUCH · Ahasanul] Comment automation answering with the Page's own
// agent. No database, network or AI.
import { beforeEach, describe, expect, it, vi } from "vitest";

const sqlMock = vi.hoisted(() => vi.fn());
const graph = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const runAgentTurn = vi.hoisted(() => vi.fn());
const aiChatMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db.server", () => ({ sql: sqlMock }));
vi.mock("@/lib/meta.server", () => ({ graphGet: graph.get, graphPost: graph.post }));
vi.mock("@/lib/agent-runtime.server", () => ({ runAgentTurn }));
vi.mock("@/integrations/orbit/client.server", () => ({ orbitAdmin: {} }));
vi.mock("@/lib/ai-provider.server", () => ({ aiChat: aiChatMock }));

import {
  agentCommentReply,
  allowsPublicPriceOrServiceInfo,
  answersBanglishInBangla,
  commentRules,
  detectCustomerLanguage,
  isAbusiveOrToxicComment,
  isNegativeOrComparativeComment,
  isCompetitorPraiseOrMention,
  isToxicOrNegativeComment,
  isQuestionOrInquiry,
  fallbackClassifyComment,
  classifyCommentAction,
  NO_REPLY,
  type CommentReplyInput,
} from "../comment-reply.server";

const AGENT = {
  id: "agent-1",
  model: "brand/chatgpt",
  temperature: "0.5",
  system_prompt: "AGENT PROMPT",
};

const input = (over: Partial<CommentReplyInput> = {}): CommentReplyInput => ({
  kind: "public",
  workspaceId: "ws",
  integrationId: "integ",
  platform: "facebook",
  credentials: { access_token: "t" },
  externalAccountId: "page-1",
  senderName: "Nusrat Jahan",
  message: "Price ?",
  postCaption: "New Supro Maxi Truck",
  ...over,
});

beforeEach(() => {
  sqlMock.mockReset();
  graph.get
    .mockReset()
    .mockResolvedValue({ ok: true, body: { name: "Open Space", category: "Community" } });
  graph.post.mockReset();
  runAgentTurn
    .mockReset()
    .mockResolvedValue({ content: "  Details-er jonno Page-e ekta message din 😊 " });
});

const withAgent = (agent: typeof AGENT | null) =>
  sqlMock.mockImplementation(async (q: string) =>
    q.includes("from public.ai_agents") ? { rows: agent ? [agent] : [] } : { rows: [] },
  );

describe("agentCommentReply", () => {
  it("returns null without an active agent, so the old prompt is used", async () => {
    withAgent(null);
    expect(await agentCommentReply(input())).toBeNull();
    expect(runAgentTurn).not.toHaveBeenCalled();
  });

  it("falls back the same way when the lookup fails", async () => {
    sqlMock.mockRejectedValue(new Error("db down"));
    expect(await agentCommentReply(input())).toBeNull();
  });

  it("answers with the agent's prompt, model, the Page's name and the comment rules", async () => {
    withAgent(AGENT);
    const reply = await agentCommentReply(input({ extraInstructions: "Mention free delivery" }));
    expect(reply).toBe("Details-er jonno Page-e ekta message din 😊");
    const args = runAgentTurn.mock.calls[0][0];
    expect(args.model).toBe("brand/chatgpt");
    expect(args.agentId).toBe("agent-1");
    expect(args.userText).toBe("Price ?");
    expect(args.usage.feature).toBe("comment_reply");
    expect(args.systemPrompt).toContain("AGENT PROMPT");
    expect(args.systemPrompt).toContain('Facebook Page "Open Space"');
    expect(args.systemPrompt).toContain('"Nusrat Jahan"');
    expect(args.systemPrompt).toContain("PUBLIC COMMENT");
    expect(args.systemPrompt).toContain("Mention free delivery");
    expect(args.systemPrompt).not.toContain("blank line between them");
    expect(args.publicCommentHidePrice).toBe(true);
  });

  it("never shows typing to the commenter", async () => {
    withAgent(AGENT);
    await agentCommentReply(input());
    expect(graph.post).not.toHaveBeenCalled();
  });
});

describe("commentRules", () => {
  it("keeps public replies short and free of personal details", () => {
    const r = commentRules(input());
    expect(r).toContain("1–2 short sentences");
    expect(r).toContain("Never ask for or mention phone numbers");
    expect(r).toContain('The post says: "New Supro Maxi Truck"');
  });

  it("makes the first DM refer to the comment", () => {
    const r = commentRules(input({ kind: "dm" }));
    expect(r).toContain("FIRST PRIVATE MESSENGER MESSAGE to Nusrat Jahan");
    expect(r).toContain('"Price ?"');
  });

  it("enforces exact script matching (Bengali/Banglish in Bengali script vs English in English)", () => {
    const r = commentRules(input({ message: "dam koto?" }));
    expect(r).toContain("EXACT SCRIPT & LANGUAGE MANDATE");
    expect(r).toContain("Bengali Script OR Banglish");
    expect(r).toContain("ABSOLUTELY NEVER reply in Banglish using English alphabet/letters");
    expect(r).toContain("MUST reply STRICTLY IN PROPER BENGALI SCRIPT");

    const eng = commentRules(input({ message: "Price please" }));
    expect(eng).toContain("Reply strictly in plain English");
  });

  it("guards against product name hallucination when no verified product is matched", () => {
    const r = commentRules(input({ linkedProduct: null }));
    expect(r).toContain("PRODUCT & ITEM REFERENCING RULES");
    expect(r).toContain("No verified inventory product is matched with this post");
    expect(r).toContain("NEVER extract or assume words from the customer's comment as a product name");
  });

  it("includes verified product details when linkedProduct is present", () => {
    const r = commentRules(
      input({
        linkedProduct: {
          id: "prod-1",
          name: "Mahindra Mini Pickup",
          price: 750000,
          status: "active",
        },
      }),
    );
    expect(r).toContain('Verified Product for this post: "Mahindra Mini Pickup"');
  });
});

// [COMMENT-RULES · Ahasanul]
describe("what a comment reply may promise", () => {
  it("lets the Page's own instructions win", () => {
    expect(commentRules(input())).toContain("THE AGENT'S INSTRUCTIONS ABOVE COME FIRST");
    expect(commentRules(input({ kind: "dm" }))).toContain("THE AGENT'S INSTRUCTIONS ABOVE COME FIRST");
  });

  it("offers the inbox only when a private message went out", () => {
    expect(commentRules(input({ dmSent: true }))).toContain("was just sent");
    const none = commentRules(input({ dmSent: false }));
    expect(none).toContain("No private message was sent");
    expect(none).not.toContain("check your inbox");
    expect(none).not.toContain("check korun");
  });

  it("tells the agent how to stay silent", () => {
    expect(commentRules(input())).toContain(NO_REPLY);
    expect(commentRules(input({ kind: "dm" }))).toContain(NO_REPLY);
  });

  it("doesn't send someone to the inbox from the inbox", () => {
    expect(commentRules(input({ kind: "dm" }))).toContain("This message IS the inbox");
  });

  it("defaults to only thanking and asking to check inbox for public reply", () => {
    const r = commentRules(input({ dmSent: true }));
    expect(r).toContain("Default public reply: ONLY warmly thank the customer and politely ask them to check their inbox message for details");
    expect(r).toContain("STRICT RULE ON PRICE & SPECS");
  });

  it("never discloses price or specs in public comments by default even when linkedProduct exists", () => {
    const p = {
      id: "prod-1",
      name: "Mahindra Bolero Maxi Truck Plus",
      price: 1250000,
      currency: "BDT",
      status: "active",
    };
    const r = commentRules(input({ kind: "public", linkedProduct: p, dmSent: true }));
    expect(r).toContain("DO NOT state any price, cost, or technical specifications");
    expect(r).not.toContain("quote the exact verified price");
  });

  it("discloses price in public comment ONLY if Comment AI Instructions explicitly state so", () => {
    const p = {
      id: "prod-1",
      name: "Mahindra Bolero Maxi Truck Plus",
      price: 1250000,
      currency: "BDT",
      status: "active",
    };
    const r = commentRules(input({
      kind: "public",
      linkedProduct: p,
      dmSent: true,
      extraInstructions: "কমেন্টে মূল্য জানিয়ে দিও",
    }));
    expect(r).toContain("quote the exact verified price (1,250,000 BDT)");
  });

  it("detects explicit permission to share price in public comments", () => {
    expect(allowsPublicPriceOrServiceInfo(undefined)).toBe(false);
    expect(allowsPublicPriceOrServiceInfo("")).toBe(false);
    expect(allowsPublicPriceOrServiceInfo("১. কমেন্টের পাবলিক রিপ্লাইতে কাস্টমারকে আন্তরিক ধন্যবাদ জানাবে")).toBe(false);
    expect(allowsPublicPriceOrServiceInfo("কমেন্টে মূল্য জানিয়ে দিও")).toBe(true);
    expect(allowsPublicPriceOrServiceInfo("কমেন্টেই দাম বলে দাও")).toBe(true);
    expect(allowsPublicPriceOrServiceInfo("Please quote price in comment reply")).toBe(true);
  });

  it("instructs private DM to provide accurate information based on product and post", () => {
    const p = {
      id: "prod-1",
      name: "Mahindra Bolero Maxi Truck Plus",
      price: 1250000,
      currency: "BDT",
      status: "active",
    };
    const r = commentRules(input({ kind: "dm", linkedProduct: p }));
    expect(r).toContain("ACCURATE INFORMATION PROTOCOL: Answer their question or respond to their comment with accurate information");
    expect(r).toContain("quote the exact verified price (1,250,000 BDT)");
  });

  it("leaves the language to a prompt that sets one", () => {
    const r = commentRules(input({ pageSetsLanguage: true }));
    expect(r).not.toContain("NEVER reply in Bengali script");
    expect(r).toContain("use the language the agent's instructions above set");
  });

  it("sees a language rule in the agent's prompt", async () => {
    sqlMock.mockResolvedValue({ rows: [{ ...AGENT, system_prompt: "Banglish input → Bangla script reply." }] });
    runAgentTurn.mockResolvedValue({ content: "ok" });
    await agentCommentReply(input());
    const sent = runAgentTurn.mock.calls.at(-1)?.[0].systemPrompt as string;
    expect(sent).not.toContain("NEVER reply in Bengali script");
  });

  it("doesn't let the AI describe the Page unprompted", () => {
    const r = commentRules(input());
    expect(r).toContain("Do not describe the Page");
    expect(r).toContain("Never work it out from the Page's name or the post");
    expect(r).not.toContain("what this Page offers");
  });

  it("tells the AI which script the comment is in", () => {
    expect(commentRules(input({ message: "দাম কত?" }))).toContain("in Bengali script");
    expect(commentRules(input({ message: "JAC Gari valo" }))).toContain("in English letters");
    expect(commentRules(input({ pageSetsLanguage: true, message: "x" }))).toContain("never from the post");
  });

  it("drops a Page's standing inbox line, keeps its other instructions", () => {
    const r = commentRules(
      input({ dmSent: false, extraInstructions: "Be warm.\nআপনার ইনবক্স চেক করতে বলবে।\nAsk them to check their inbox." }),
    );
    expect(r).toContain("Be warm.");
    expect(r).not.toContain("চেক করতে বলবে");
    expect(r).not.toContain("check their inbox");
  });

  it("tells a prompt that overrides Banglish from one that only mentions it", () => {
    expect(answersBanglishInBangla("Banglish input → Bangla script reply.")).toBe(true);
    expect(answersBanglishInBangla("Never reply in Banglish.")).toBe(true);
    expect(answersBanglishInBangla("Never send Banglish to customers.")).toBe(true);
    expect(
      answersBanglishInBangla('Bangla typed in English letters (Banglish, e.g. "tumi ki ai?") get a reply in English letters.'),
    ).toBe(false);
    expect(answersBanglishInBangla("Match the style: Banglish gets Banglish.")).toBe(false);
    expect(answersBanglishInBangla("Be polite.")).toBe(false);
  });

  it("keeps other brands out of public replies", () => {
    expect(commentRules(input())).toContain("don't repeat that brand's name");
  });

  it("returns the silence marker, even with text around it", async () => {
    sqlMock.mockResolvedValue({ rows: [AGENT] });
    runAgentTurn.mockResolvedValue({ content: "[no-reply]" });
    expect(await agentCommentReply(input())).toBe(NO_REPLY);
    runAgentTurn.mockResolvedValue({ content: "Sorry. [No-Reply]" });
    expect(await agentCommentReply(input())).toBe(NO_REPLY);
  });
});

describe("post text", () => {
  it("reads the post's text from Facebook when it wasn't saved, once", async () => {
    withAgent(AGENT);
    graph.get.mockImplementation(async (path: string) =>
      path.startsWith("/post-9?")
        ? { ok: true, body: { message: "One more chapter… and suddenly, it's midnight! 📖" } }
        : { ok: true, body: { name: "Open Space" } },
    );
    await agentCommentReply(input({ postCaption: "", externalPostId: "post-9" }));
    await agentCommentReply(input({ postCaption: "", externalPostId: "post-9" }));
    expect(runAgentTurn.mock.calls[0][0].systemPrompt).toContain(
      'The post says: "One more chapter… and suddenly, it\'s midnight! 📖"',
    );
    expect(graph.get.mock.calls.filter(([p]) => String(p).startsWith("/post-9?"))).toHaveLength(1);
  });

  it("uses the saved caption without asking Facebook", async () => {
    withAgent(AGENT);
    await agentCommentReply(input({ postCaption: "Saved text", externalPostId: "post-10" }));
    expect(graph.get.mock.calls.some(([p]) => String(p).startsWith("/post-10?"))).toBe(false);
  });

  it("says when the post has no text", () => {
    expect(commentRules(input({ postCaption: "" }))).toContain("The post has no text");
  });
});

describe("allowsPublicPriceOrServiceInfo", () => {
  it("detects explicit permission in Bengali and English", () => {
    expect(allowsPublicPriceOrServiceInfo("কমেন্টে দাম বলে দিবে")).toBe(true);
    expect(allowsPublicPriceOrServiceInfo("দাম কমেন্টে জানাবে")).toBe(true);
    expect(allowsPublicPriceOrServiceInfo("please give price in public comment")).toBe(true);
    expect(allowsPublicPriceOrServiceInfo("price in comment")).toBe(true);
  });

  it("rejects when instruction forbids or does not permit public price", () => {
    expect(allowsPublicPriceOrServiceInfo(null)).toBe(false);
    expect(allowsPublicPriceOrServiceInfo("")).toBe(false);
    expect(allowsPublicPriceOrServiceInfo("Be polite and friendly")).toBe(false);
    expect(allowsPublicPriceOrServiceInfo("ইনবক্সে দাম বলো")).toBe(false);
    expect(allowsPublicPriceOrServiceInfo("কমেন্টে কোনো দাম বলবে না")).toBe(false);
    expect(allowsPublicPriceOrServiceInfo("never give price in public comment")).toBe(false);
  });
});

describe("isAbusiveOrToxicComment", () => {
  it("flags offensive and abusive comments in Bengali, Banglish, and English", () => {
    expect(isAbusiveOrToxicComment("এই বাল প্রোডাক্ট")).toBe(true);
    expect(isAbusiveOrToxicComment("tora shobai bokachoda")).toBe(true);
    expect(isAbusiveOrToxicComment("fuck off")).toBe(true);
  });

  it("does not flag clean and normal customer inquiries", () => {
    expect(isAbusiveOrToxicComment("দাম কত?")).toBe(false);
    expect(isAbusiveOrToxicComment("বালতি কত টাকা?")).toBe(false);
    expect(isAbusiveOrToxicComment("Good product, thanks!")).toBe(false);
  });
});

describe("detectCustomerLanguage", () => {
  it("detects English comments properly even when very short", () => {
    expect(detectCustomerLanguage("Price")).toBe("english");
    expect(detectCustomerLanguage("Price please")).toBe("english");
    expect(detectCustomerLanguage("How much?")).toBe("english");
    expect(detectCustomerLanguage("Is it available?")).toBe("english");
    expect(detectCustomerLanguage("Details please")).toBe("english");
  });

  it("detects Bengali script comments", () => {
    expect(detectCustomerLanguage("দাম কত?")).toBe("bengali");
    expect(detectCustomerLanguage("৫০০ লিটার কত টাকা?")).toBe("bengali");
    expect(detectCustomerLanguage("বিস্তারিত বলুন")).toBe("bengali");
  });

  it("detects Banglish (Romanized Bengali) comments", () => {
    expect(detectCustomerLanguage("dam koto")).toBe("banglish");
    expect(detectCustomerLanguage("price koto?")).toBe("banglish");
    expect(detectCustomerLanguage("vai gari ache?")).toBe("banglish");
    expect(detectCustomerLanguage("bistarito bolen")).toBe("banglish");
  });
});

describe("isNegativeOrComparativeComment", () => {
  it("flags comparative and competitor comments", () => {
    expect(isNegativeOrComparativeComment("BD cleaning apnader theke valo")).toBe(true);
    expect(isNegativeOrComparativeComment("অন্য কোম্পানি আপনাদের চেয়ে ভালো")).toBe(true);
    expect(isNegativeOrComparativeComment("অন্য কোম্পানি ভালো")).toBe(true);
    expect(isNegativeOrComparativeComment("onno company valo")).toBe(true);
    expect(isNegativeOrComparativeComment("XYZ is better than you")).toBe(true);
    expect(isNegativeOrComparativeComment("apnader theke onno brand bhalo")).toBe(true);
  });

  it("flags negative service and quality reviews", () => {
    expect(isNegativeOrComparativeComment("আপনাদের সার্ভিস ভালো না")).toBe(true);
    expect(isNegativeOrComparativeComment("service valo na")).toBe(true);
    expect(isNegativeOrComparativeComment("বাজে প্রোডাক্ট")).toBe(true);
    expect(isNegativeOrComparativeComment("faltu service")).toBe(true);
    expect(isNegativeOrComparativeComment("কেউ নিবেন না")).toBe(true);
  });

  it("does not flag clean comments, inquiries, or compliments", () => {
    expect(isNegativeOrComparativeComment("দাম কত?")).toBe(false);
    expect(isNegativeOrComparativeComment("dam koto?")).toBe(false);
    expect(isNegativeOrComparativeComment("অনেক ভালো সার্ভিস")).toBe(false);
    expect(isNegativeOrComparativeComment("Great product!")).toBe(false);
  });
});

describe("isToxicOrNegativeComment", () => {
  it("flags slurs, abuse, scam accusations, and negative reviews", () => {
    expect(isToxicOrNegativeComment("আপনাদের সার্ভিস ভালো না")).toBe(true);
    expect(isToxicOrNegativeComment("প্রোডাক্টের কোয়ালিটি খারাপ")).toBe(true);
    expect(isToxicOrNegativeComment("ফালতু সার্ভিস, ভুলেও কিনবেন না")).toBe(true);
    expect(isToxicOrNegativeComment("worst service ever, total fraud")).toBe(true);
    expect(isToxicOrNegativeComment("tora shob cheat batpar")).toBe(true);
    expect(isToxicOrNegativeComment("fuck off")).toBe(true);
  });

  it("does not flag clean comments, questions, or praise", () => {
    expect(isToxicOrNegativeComment("দাম কত?")).toBe(false);
    expect(isToxicOrNegativeComment("Very good quality, loved it!")).toBe(false);
    expect(isToxicOrNegativeComment("অনেক সুন্দর সার্ভিস")).toBe(false);
  });
});

describe("isQuestionOrInquiry", () => {
  it("detects questions and buying inquiries", () => {
    expect(isQuestionOrInquiry("Price please")).toBe(true);
    expect(isQuestionOrInquiry("দাম কত?")).toBe(true);
    expect(isQuestionOrInquiry("Available ache?")).toBe(true);
    expect(isQuestionOrInquiry("How much?")).toBe(true);
    expect(isQuestionOrInquiry("order kivabe korbo")).toBe(true);
    expect(isQuestionOrInquiry("কবে পাবো?")).toBe(true);
  });

  it("does not flag simple compliments, greetings, or reactions", () => {
    expect(isQuestionOrInquiry("Nice")).toBe(false);
    expect(isQuestionOrInquiry("Good product")).toBe(false);
    expect(isQuestionOrInquiry("সুন্দর")).toBe(false);
    expect(isQuestionOrInquiry("❤️")).toBe(false);
    expect(isQuestionOrInquiry("মাশাল্লাহ")).toBe(false);
    expect(isQuestionOrInquiry("Hello")).toBe(false);
  });
});

describe("isCompetitorPraiseOrMention", () => {
  it("detects competitor vehicle praise on Mahindra page (e.g. JAC gari valo, Tata gari valo onk)", () => {
    expect(isCompetitorPraiseOrMention("JAC gari valo", "Mahindra Mini Pickup")).toBe(true);
    expect(isCompetitorPraiseOrMention("Tata gari valo onk", "Mahindra Mini Pickup - ACI Motors Ltd.")).toBe(true);
    expect(isCompetitorPraiseOrMention("DFSK pickup valo", "Mahindra Mini Pickup")).toBe(true);
    expect(isCompetitorPraiseOrMention("টাটা গাড়ি অনেক ভালো", "Mahindra Mini Pickup")).toBe(true);
    expect(isCompetitorPraiseOrMention("জ্যাক গাড়ি ভালো", "Mahindra Mini Pickup")).toBe(true);
  });

  it("detects competitor motorcycle praise on ACI Motors page (e.g. TVS bike valo)", () => {
    expect(isCompetitorPraiseOrMention("TVS bike valo", "ACI Motors Ltd.")).toBe(true);
    expect(isCompetitorPraiseOrMention("Bajaj pulsar best", "ACI Motors Ltd.")).toBe(true);
    expect(isCompetitorPraiseOrMention("Honda gari valo", "ACI Motors Ltd.")).toBe(true);
    expect(isCompetitorPraiseOrMention("টিভিএস বাইক ভালো", "ACI Motors Ltd.")).toBe(true);
    expect(isCompetitorPraiseOrMention("বাজাজ পালসার ভালো", "ACI Motors Ltd.")).toBe(true);
  });

  it("does not flag our own brand praise", () => {
    expect(isCompetitorPraiseOrMention("Mahindra gari valo", "Mahindra Mini Pickup")).toBe(false);
    expect(isCompetitorPraiseOrMention("মাহিন্দ্রা গাড়ি অনেক ভালো", "Mahindra Mini Pickup")).toBe(false);
    expect(isCompetitorPraiseOrMention("Yamaha bike valo", "Yamaha Bangladesh")).toBe(false);
  });

  it("does not flag clean price inquiries or questions", () => {
    expect(isCompetitorPraiseOrMention("দাম কত?", "Mahindra Mini Pickup")).toBe(false);
    expect(isCompetitorPraiseOrMention("price please", "ACI Motors Ltd.")).toBe(false);
  });
});

describe("fallbackClassifyComment", () => {
  it("classifies abusive comments as HIDE", () => {
    expect(fallbackClassifyComment("fuck off").decision).toBe("HIDE");
    expect(fallbackClassifyComment("টাকা মেরে দিছে চিটার বাটপার").decision).toBe("HIDE");
  });

  it("classifies competitor comparisons, JAC on Mahindra, TVS on ACI as IGNORE", () => {
    expect(fallbackClassifyComment("অন্য কোম্পানি আপনাদের চেয়ে ভালো").decision).toBe("IGNORE");
    expect(fallbackClassifyComment("faltu service, keu kinben na").decision).toBe("IGNORE");
    expect(fallbackClassifyComment("JAC gari valo", "Mahindra Mini Pickup").decision).toBe("IGNORE");
    expect(fallbackClassifyComment("TVS bike valo", "ACI Motors Ltd.").decision).toBe("IGNORE");
  });

  it("classifies price and buying questions as REPLY_AND_DM", () => {
    expect(fallbackClassifyComment("dam koto?").decision).toBe("REPLY_AND_DM");
    expect(fallbackClassifyComment("price please").decision).toBe("REPLY_AND_DM");
    expect(fallbackClassifyComment("details").decision).toBe("REPLY_AND_DM");
  });

  it("classifies general positive remarks as REPLY_PUBLIC_ONLY", () => {
    expect(fallbackClassifyComment("অনেক সুন্দর গাড়ি").decision).toBe("REPLY_PUBLIC_ONLY");
    expect(fallbackClassifyComment("Nice picture").decision).toBe("REPLY_PUBLIC_ONLY");
  });
});

describe("classifyCommentAction", () => {
  beforeEach(() => {
    aiChatMock.mockReset();
  });

  it("returns IGNORE for empty comments", async () => {
    const res = await classifyCommentAction({ commentText: "   " });
    expect(res.decision).toBe("IGNORE");
  });

  it("immediately returns HIDE for abusive slurs via safety net without calling AI", async () => {
    const res = await classifyCommentAction({ commentText: "fuck off bitch" });
    expect(res.decision).toBe("HIDE");
    expect(aiChatMock).not.toHaveBeenCalled();
  });

  it("immediately returns IGNORE for rival vehicle praise (e.g. JAC on Mahindra)", async () => {
    const res = await classifyCommentAction({
      commentText: "JAC gari valo",
      pageName: "Mahindra Mini Pickup",
    });
    expect(res.decision).toBe("IGNORE");
    expect(res.reason).toContain("Competitor brand");
    expect(aiChatMock).not.toHaveBeenCalled();
  });

  it("immediately returns IGNORE for rival bike praise (e.g. TVS on ACI Motors)", async () => {
    const res = await classifyCommentAction({
      commentText: "TVS bike valo",
      pageName: "ACI Motors Ltd.",
    });
    expect(res.decision).toBe("IGNORE");
    expect(res.reason).toContain("Competitor brand");
    expect(aiChatMock).not.toHaveBeenCalled();
  });

  it("uses AI decision when AI classifies competitor praise as IGNORE", async () => {
    aiChatMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                decision: "IGNORE",
                reason: "Praised competitor brand on our page",
              }),
            },
          },
        ],
      }),
    });

    const res = await classifyCommentAction({
      commentText: "Geely gari super",
      pageName: "Mahindra Mini Pickup - ACI Motors Ltd.",
    });

    expect(res.decision).toBe("IGNORE");
    expect(res.reason).toContain("Praised competitor");
  });

  it("uses AI decision when customer asks for price (REPLY_AND_DM)", async () => {
    aiChatMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                decision: "REPLY_AND_DM",
                reason: "Customer asked for price inquiry",
              }),
            },
          },
        ],
      }),
    });

    const res = await classifyCommentAction({
      commentText: "dam",
      pageName: "Ghorer sheba BD",
    });

    expect(res.decision).toBe("REPLY_AND_DM");
  });

  it("uses AI decision when customer leaves a compliment (REPLY_PUBLIC_ONLY)", async () => {
    aiChatMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                decision: "REPLY_PUBLIC_ONLY",
                reason: "Customer praised our vehicle",
              }),
            },
          },
        ],
      }),
    });

    const res = await classifyCommentAction({
      commentText: "Mahindra gari onek shundor",
      pageName: "Mahindra Mini Pickup - ACI Motors Ltd.",
    });

    expect(res.decision).toBe("REPLY_PUBLIC_ONLY");
  });

  it("falls back to rule-based classification if AI call fails", async () => {
    aiChatMock.mockRejectedValueOnce(new Error("AI timeout"));

    const res = await classifyCommentAction({
      commentText: "Price please",
      pageName: "Mahindra Mini Pickup",
    });

    expect(res.decision).toBe("REPLY_AND_DM");
  });
});
