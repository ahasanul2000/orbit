import { describe, expect, it } from "vitest";

import {
  isAllowedWebChatOrigin,
  normalizeWebsiteUrl,
  readWebChatConfig,
} from "@/lib/webchat/config";
import { WEBCHAT_WIDGET_SCRIPT } from "@/lib/webchat/widget-script";
import {
  composeWebChatSystemPrompt,
  resolveWebChatChatAgentSelection,
} from "@/lib/webchat/agent-selection";

describe("Web Chat configuration", () => {
  it("normalizes a website URL and removes the www alias", () => {
    expect(normalizeWebsiteUrl("https://www.example.com/support")).toEqual({
      origin: "https://www.example.com",
      hostname: "example.com",
    });
  });

  it("allows the configured host and its subdomains only", () => {
    const config = readWebChatConfig({
      website_url: "https://example.com",
      allowed_hostname: "example.com",
    });

    expect(isAllowedWebChatOrigin("https://example.com", config)).toBe(true);
    expect(isAllowedWebChatOrigin("https://shop.example.com", config)).toBe(true);
    expect(isAllowedWebChatOrigin("https://example.com.attacker.test", config)).toBe(false);
    expect(isAllowedWebChatOrigin(null, config)).toBe(false);
  });

  it("falls back to safe visual defaults for malformed metadata", () => {
    const config = readWebChatConfig({ primary_color: "red", position: "center" });
    expect(config.primary_color).toBe("#4f46e5");
    expect(config.position).toBe("right");
  });
});

describe("Web Chat embed", () => {
  it("ships valid standalone JavaScript with responsive mobile rules", () => {
    expect(() => new Function(WEBCHAT_WIDGET_SCRIPT)).not.toThrow();
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("@media(max-width:639px)");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("height:100dvh");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("attachShadow");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("Choose a Chat Agent");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("selectedChatAgentKey");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("data.conversationExists === true");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain('class="welcome row outbound"');
    expect(WEBCHAT_WIDGET_SCRIPT).toContain('class="bubble welcome-bubble"');
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("Changing the Chat Agent will end");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain('aria-label="Change agent"');
    expect(WEBCHAT_WIDGET_SCRIPT).toContain('title="Change agent"');
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("sessionGeneration");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("mutationRevision");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("clientMessageId");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("state.refreshing");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain('cache: "no-store"');
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("Object.prototype.hasOwnProperty.call");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("renderMessages([], true)");
    expect(WEBCHAT_WIDGET_SCRIPT).not.toContain('class="end-chat"');
    expect(WEBCHAT_WIDGET_SCRIPT).not.toContain(">End chat</button>");
    expect(WEBCHAT_WIDGET_SCRIPT).toContain('action: "end"');
    expect(WEBCHAT_WIDGET_SCRIPT).toContain("This chat has ended");
    expect(WEBCHAT_WIDGET_SCRIPT).not.toContain("Usually replies instantly");
  });
});

describe("Web Chat agent selection", () => {
  it("accepts an explicitly selected available agent", () => {
    expect(
      resolveWebChatChatAgentSelection({
        availableAgentKeys: ["support"],
        requestedAgentKey: "support",
        conversationExists: false,
      }),
    ).toBe("support");
  });

  it("rejects an agent that is not deployed to this Web Chat", () => {
    expect(() =>
      resolveWebChatChatAgentSelection({
        availableAgentKeys: ["support"],
        requestedAgentKey: "billing",
        conversationExists: false,
      }),
    ).toThrow("not available");
  });

  it("locks the selected agent for the life of a conversation", () => {
    expect(() =>
      resolveWebChatChatAgentSelection({
        availableAgentKeys: ["support", "billing"],
        requestedAgentKey: "billing",
        conversationExists: true,
        lockedAgentKey: "support",
      }),
    ).toThrow("locked");
  });

  it("layers Web Chat instructions after the agent instructions", () => {
    const prompt = composeWebChatSystemPrompt("Main role", "support", "Be concise");
    expect(prompt).toContain("Main role");
    expect(prompt).toContain("Act as the Support Agent");
    expect(prompt).toContain("Web Chat role instructions:\n\nBe concise");
  });

  it("requires an explicit selection even when only one fixed agent is enabled", () => {
    expect(() =>
      resolveWebChatChatAgentSelection({
        availableAgentKeys: ["support"],
        conversationExists: false,
      }),
    ).toThrow("Choose a Chat Agent");
  });
});
