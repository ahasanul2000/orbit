import { describe, expect, it } from "vitest";

import {
  isAllowedWebChatOrigin,
  normalizeWebsiteUrl,
  readWebChatConfig,
} from "@/lib/webchat/config";
import { WEBCHAT_WIDGET_SCRIPT } from "@/lib/webchat/widget-script";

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
  });
});
