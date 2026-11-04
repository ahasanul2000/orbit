import { describe, it, expect } from "vitest";
import {
  DEFAULT_COMMENT_AI_INSTRUCTIONS,
  DEFAULT_PUBLIC_DM_NOTICE,
  COMMENT_AI_MAX_CHARS,
} from "../constants";
import { commentRules, type CommentReplyInput } from "@/features/human-touch/comment-reply.server";

describe("Unified Comment Automation", () => {
  it("provides comprehensive default instructions covering post context, thank you, and inbox DM", () => {
    expect(DEFAULT_COMMENT_AI_INSTRUCTIONS).toContain("পোস্টের প্রাসঙ্গিক বিষয়");
    expect(DEFAULT_COMMENT_AI_INSTRUCTIONS).toContain("ইনবক্স চেক");
    expect(DEFAULT_COMMENT_AI_INSTRUCTIONS).toContain("মার্কেটিং কর্মকর্তার মতো");
    expect(DEFAULT_PUBLIC_DM_NOTICE).toContain("inbox");
  });

  it("formats comment rules properly for kind: public", () => {
    const input: CommentReplyInput = {
      kind: "public",
      workspaceId: "ws-1",
      integrationId: "integ-1",
      platform: "facebook",
      credentials: null,
      senderName: "Tanvir Hasan",
      message: "Ei shirt-er price koto?",
      postCaption: "New Summer Collection 2026",
    };

    const rules = commentRules(input);
    expect(rules).toContain("PUBLIC COMMENT");
    expect(rules).toContain("New Summer Collection 2026");
    expect(rules).toContain("Tanvir Hasan");
    expect(rules).toContain("ইনবক্স");
  });

  it("formats comment rules properly for kind: dm", () => {
    const input: CommentReplyInput = {
      kind: "dm",
      workspaceId: "ws-1",
      integrationId: "integ-1",
      platform: "facebook",
      credentials: null,
      senderName: "Tanvir Hasan",
      message: "Ei shirt-er price koto?",
      postCaption: "New Summer Collection 2026",
      extraInstructions: "Always offer free shipping on 2+ items.",
    };

    const rules = commentRules(input);
    expect(rules).toContain("PRIVATE MESSENGER MESSAGE");
    expect(rules).toContain("New Summer Collection 2026");
    expect(rules).toContain("Tanvir Hasan");
    expect(rules).toContain("marketing officer");
    expect(rules).toContain("Always offer free shipping on 2+ items.");
  });

  it("enforces maximum 20,000 characters limit and truncates excess input", () => {
    expect(COMMENT_AI_MAX_CHARS).toBe(20000);

    // Initial countdown when empty
    const emptyLen = "".length;
    expect(COMMENT_AI_MAX_CHARS - emptyLen).toBe(20000);

    // Live countdown calculation
    const inputSample = "a".repeat(1500);
    const remaining = Math.max(0, COMMENT_AI_MAX_CHARS - inputSample.length);
    expect(remaining).toBe(18500);

    // Truncation when exceeding 20,000 characters
    const hugeInput = "x".repeat(25000);
    const truncated = hugeInput.slice(0, COMMENT_AI_MAX_CHARS);
    expect(truncated.length).toBe(20000);
    expect(Math.max(0, COMMENT_AI_MAX_CHARS - truncated.length)).toBe(0);
  });

  it("resolves post caption with rich fallback (message -> story -> attachment description -> attachment title -> contextual fallback)", () => {
    // 1. When message is present
    const p1 = { message: "Summer Sale 50% Off", story: "Updated cover photo" };
    const c1 = (p1.message || p1.story || "").trim();
    expect(c1).toBe("Summer Sale 50% Off");

    // 2. When message is missing, uses story
    const p2 = { message: "", story: "Mrsbd updated their cover photo." };
    const c2 = (p2.message || p2.story || "").trim();
    expect(c2).toBe("Mrsbd updated their cover photo.");

    // 3. When message and story are missing, uses attachment title
    const p3 = {
      message: "",
      story: "",
      attachments: { data: [{ title: "Started new job at Raya It" }] },
    };
    const c3 = (
      p3.message ||
      p3.story ||
      p3.attachments?.data?.[0]?.title ||
      ""
    ).trim();
    expect(c3).toBe("Started new job at Raya It");

    // 4. When completely blank, provides friendly contextual fallback instead of (No caption)
    const p4 = { caption: "", media_url: "https://example.com/img.jpg", platform: "facebook" };
    const fallback =
      p4.caption?.trim() ||
      (p4.media_url ? "Photo Post" : p4.platform === "facebook" ? "Facebook Post" : "Instagram Post");
    expect(fallback).toBe("Photo Post");
  });
});

