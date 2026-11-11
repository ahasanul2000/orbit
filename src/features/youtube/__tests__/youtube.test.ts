import { describe, it, expect } from "vitest";
import { normalize, findMatchingYouTubeCommonReply } from "../match";
import { PERSONA_DEFINITIONS, type YouTubeCommonReply } from "../types";

describe("YouTube Match & Normalization", () => {
  it("normalizes English and Bengali text with punctuation and whitespace", () => {
    expect(normalize("  Hello, World!  ")).toBe("hello world");
    expect(normalize("দাম কত???")).toBe("দাম কত");
    expect(normalize("ভাইয়া শোরুম কোথায় পাব?")).toBe("ভাইয়া শোরুম কোথায় পাব");
  });

  it("matches canned replies in short_message mode", () => {
    const mockReplies: YouTubeCommonReply[] = [
      {
        id: "rep-1",
        workspace_id: "ws-1",
        channel_id: null,
        title: "Pricing & Offers",
        keywords: ["দাম কত", "price", "dam koto", "rate"],
        reply_text: "Please inbox us for price details.",
        match_mode: "short_message",
        is_enabled: true,
        is_system_default: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      {
        id: "rep-2",
        workspace_id: "ws-1",
        channel_id: null,
        title: "Showroom Location",
        keywords: ["showroom", "ঠিকানা", "location"],
        reply_text: "Our showroom is located at Mirpur, Dhaka.",
        match_mode: "anywhere",
        is_enabled: true,
        is_system_default: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];

    // Short message exact match
    const match1 = findMatchingYouTubeCommonReply("দাম কত?", mockReplies);
    expect(match1).not.toBeNull();
    expect(match1?.reply.id).toBe("rep-1");
    expect(match1?.matchedKeyword).toBe("দাম কত");

    // English keyword match
    const match2 = findMatchingYouTubeCommonReply("price please", mockReplies);
    expect(match2).not.toBeNull();
    expect(match2?.reply.id).toBe("rep-1");

    // Substring anywhere match
    const match3 = findMatchingYouTubeCommonReply(
      "ভাই আপনাদের নতুন showroom টি ঠিক কোথায় অবস্থিত?",
      mockReplies
    );
    expect(match3).not.toBeNull();
    expect(match3?.reply.id).toBe("rep-2");

    // No match
    const match4 = findMatchingYouTubeCommonReply("দারুণ ভিডিও ভাইয়া", mockReplies);
    expect(match4).toBeNull();
  });

  it("validates all channel personas have labels, descriptions, and default prompts", () => {
    const personas = Object.keys(PERSONA_DEFINITIONS) as Array<keyof typeof PERSONA_DEFINITIONS>;
    expect(personas.length).toBeGreaterThanOrEqual(5);

    for (const key of personas) {
      const def = PERSONA_DEFINITIONS[key];
      expect(def.id).toBe(key);
      expect(def.label.length).toBeGreaterThan(0);
      expect(def.description.length).toBeGreaterThan(0);
      expect(def.defaultPrompt.length).toBeGreaterThan(0);
    }
  });
});
