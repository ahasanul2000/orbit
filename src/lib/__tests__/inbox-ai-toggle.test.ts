import { describe, expect, it } from "vitest";

describe("Inbox Per-Conversation AI Toggle Logic", () => {
  it("defaults to AI enabled (true) when ai_reply_enabled is true, null, or undefined", () => {
    const convWithTrue = { id: "c1", ai_reply_enabled: true };
    const convWithNull = { id: "c2", ai_reply_enabled: null };
    const convWithUndefined = { id: "c3", ai_reply_enabled: undefined };

    expect(convWithTrue.ai_reply_enabled !== false).toBe(true);
    expect(convWithNull.ai_reply_enabled !== false).toBe(true);
    expect(convWithUndefined.ai_reply_enabled !== false).toBe(true);
  });

  it("evaluates to AI disabled (false) only when ai_reply_enabled is strictly false", () => {
    const convWithFalse = { id: "c4", ai_reply_enabled: false };
    expect(convWithFalse.ai_reply_enabled !== false).toBe(false);
  });

  it("properly resolves channel deployment state from AI Agents Channel configuration", () => {
    const deployments = [
      { id: "dep-1", integration_id: "integ-1", is_enabled: true },
      { id: "dep-2", integration_id: "integ-2", is_enabled: false },
    ];

    function isChannelAiEnabled(integrationId: string | null) {
      if (!integrationId) return false;
      return deployments.some((d) => d.integration_id === integrationId && d.is_enabled);
    }

    // Enabled deployment
    expect(isChannelAiEnabled("integ-1")).toBe(true);
    // Disabled deployment
    expect(isChannelAiEnabled("integ-2")).toBe(false);
    // Unknown or disconnected channel
    expect(isChannelAiEnabled("integ-3")).toBe(false);
    expect(isChannelAiEnabled(null)).toBe(false);
  });

  it("determines conversation AI auto-reply decision matrix correctly", () => {
    function shouldAutoReply(channelAiEnabled: boolean, convAiReplyEnabled?: boolean | null) {
      if (!channelAiEnabled) return false;
      return convAiReplyEnabled !== false;
    }

    // Channel OFF, Conv ON -> False (channel off disables switch)
    expect(shouldAutoReply(false, true)).toBe(false);

    // Channel OFF, Conv OFF -> False
    expect(shouldAutoReply(false, false)).toBe(false);

    // Channel ON, Conv ON (default) -> True (AI auto-replies)
    expect(shouldAutoReply(true, true)).toBe(true);
    expect(shouldAutoReply(true, null)).toBe(true);
    expect(shouldAutoReply(true, undefined)).toBe(true);

    // Channel ON, Conv toggled OFF by user -> False (AI paused for this customer)
    expect(shouldAutoReply(true, false)).toBe(false);
  });
});

