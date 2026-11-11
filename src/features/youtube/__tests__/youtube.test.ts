import { describe, it, expect } from "vitest";
import { normalize, wordCount, containsKeyword, findMatchingYouTubeCommonReply } from "../match";
import { PERSONA_DEFINITIONS, type YouTubeCommonReply } from "../types";

describe("YouTube Comment Automation - Matching Engine", () => {
  it("normalizes Bengali and English punctuation properly", () => {
    expect(normalize("দাম কত??")).toBe("দাম কত");
    expect(normalize("শোরুমের ঠিকানা কোথায়। দয়া করে জানান॥")).toBe("শোরুমের ঠিকানা কোথায় দয়া করে জানান");
    expect(normalize("  Hello,   World!  ")).toBe("hello world");
  });

  it("calculates word count accurately", () => {
    expect(wordCount("দাম কত")).toBe(2);
    expect(wordCount("ভাইয়া শোরুমের ঠিকানা কোথায়?")).toBe(4);
    expect(wordCount("")).toBe(0);
  });

  it("detects keywords in sentences", () => {
    expect(containsKeyword("ভাইয়া আপনাদের শোরুম কোথায়?", "শোরুম")).toBe(true);
    expect(containsKeyword("শোরুমের ঠিকানাটা দিন", "ঠিকানা")).toBe(true);
    expect(containsKeyword("What is the price of this product?", "price")).toBe(true);
    expect(containsKeyword("This is a location", "loc")).toBe(false);
  });

  describe("findMatchingYouTubeCommonReply", () => {
    const mockReplies: YouTubeCommonReply[] = [
      {
        id: "r1",
        workspace_id: "w1",
        channel_id: null, // global
        title: "দাম ও অফার",
        keywords: ["দাম", "দাম কত", "price"],
        reply_text: "আমাদের মূল্য জানতে ইনবক্স করুন।",
        match_mode: "short_message",
        is_enabled: true,
        is_system_default: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: "r2",
        workspace_id: "w1",
        channel_id: null,
        title: "ঠিকানা",
        keywords: ["ঠিকানা", "শোরুম"],
        reply_text: "আমাদের শোরুম তেজগাঁও, ঢাকা।",
        match_mode: "short_message",
        is_enabled: true,
        is_system_default: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: "r3",
        workspace_id: "w1",
        channel_id: "c1", // channel specific
        title: "চ্যানেল ১ এর বিশেষ অফার",
        keywords: ["দাম কত"],
        reply_text: "চ্যানেল ১ এর দর্শকদের জন্য বিশেষ ছাড় চলছে!",
        match_mode: "short_message",
        is_enabled: true,
        is_system_default: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    it("matches the best keyword and returns the common reply", () => {
      const match = findMatchingYouTubeCommonReply("ভাইয়া এটার শোরুম কোথায়?", mockReplies);
      expect(match).not.toBeNull();
      expect(match?.reply.id).toBe("r2");
      expect(match?.matchedKeyword).toBe("শোরুম");
    });

    it("prioritizes channel-specific replies over global replies", () => {
      const match = findMatchingYouTubeCommonReply("এটার দাম কত ভাই?", mockReplies);
      expect(match).not.toBeNull();
      expect(match?.reply.id).toBe("r3"); // Channel specific r3 wins over global r1
      expect(match?.reply.reply_text).toContain("চ্যানেল ১ এর দর্শকদের জন্য");
    });

    it("chooses the longest matched keyword when multiple match", () => {
      const globalOnlyReplies = mockReplies.filter((r) => r.channel_id === null);
      const match = findMatchingYouTubeCommonReply("এটার দাম কত?", globalOnlyReplies);
      expect(match).not.toBeNull();
      expect(match?.matchedKeyword).toBe("দাম কত"); // longer than "দাম"
    });

    it("skips short_message matching if the message is too long and complex", () => {
      const longMessage =
        "আমি অনেক দিন ধরে এই বাইকটা কেনার চেষ্টা করছি কিন্তু শোরুম এ গিয়ে খুঁজে পাচ্ছি না আপনারা কি দয়া করে বলবেন শোরুম টা এক্সাক্টলি কোথায় এবং শুক্রবার কি খোলা থাকে?";
      const match = findMatchingYouTubeCommonReply(longMessage, mockReplies);
      expect(match).toBeNull(); // Let the AI answer complex questions
    });

    it("returns null when no keywords match", () => {
      const match = findMatchingYouTubeCommonReply("ভিডিওর ক্যামেরা কোয়ালিটি অনেক ভালো হয়েছে", mockReplies);
      expect(match).toBeNull();
    });

    it("ignores disabled common replies", () => {
      const disabledReplies: YouTubeCommonReply[] = [
        {
          ...mockReplies[0],
          is_enabled: false,
        },
      ];
      const match = findMatchingYouTubeCommonReply("দাম কত?", disabledReplies);
      expect(match).toBeNull();
    });
  });

  describe("Channel Personas Configuration", () => {
    it("has all required persona archetypes configured", () => {
      const archetypes = ["customer_support", "sales", "tech_review", "vlog_creator", "educational", "custom"];
      for (const arch of archetypes) {
        expect(PERSONA_DEFINITIONS[arch as keyof typeof PERSONA_DEFINITIONS]).toBeDefined();
        expect(PERSONA_DEFINITIONS[arch as keyof typeof PERSONA_DEFINITIONS].defaultPrompt.length).toBeGreaterThan(10);
      }
    });
  });
});
