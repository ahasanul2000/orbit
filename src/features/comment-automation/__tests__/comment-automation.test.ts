import { describe, it, expect } from "vitest";
import {
  DEFAULT_COMMENT_AI_INSTRUCTIONS,
  DEFAULT_PUBLIC_DM_NOTICE,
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
});
