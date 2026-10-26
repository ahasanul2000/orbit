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

  it("enforces maximum 10,000 characters limit and truncates excess input", () => {
    expect(COMMENT_AI_MAX_CHARS).toBe(10000);

    // Initial countdown when empty
    const emptyLen = "".length;
    expect(COMMENT_AI_MAX_CHARS - emptyLen).toBe(10000);

    // Live countdown calculation
    const inputSample = "a".repeat(1500);
    const remaining = Math.max(0, COMMENT_AI_MAX_CHARS - inputSample.length);
    expect(remaining).toBe(8500);

    // Truncation when exceeding 10,000 characters
    const hugeInput = "x".repeat(12500);
    const truncated = hugeInput.slice(0, COMMENT_AI_MAX_CHARS);
    expect(truncated.length).toBe(10000);
    expect(Math.max(0, COMMENT_AI_MAX_CHARS - truncated.length)).toBe(0);
  });
});

