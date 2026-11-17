import { describe, expect, it, afterEach } from "vitest";
import { buildAuthorizeUrl } from "../meta-oauth.server";

describe("buildAuthorizeUrl scopes for regular users and platform admins", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("requests only approved scopes for regular users on Messenger", () => {
    delete process.env.META_REQUEST_ENGAGEMENT_SCOPES;
    delete process.env.META_REQUEST_POSTING_SCOPES;
    delete process.env.META_REQUEST_INSIGHTS_SCOPES;
    delete process.env.META_REQUEST_UTILITY_SCOPE;

    const urlString = buildAuthorizeUrl({
      appId: "12345",
      redirectUri: "https://orbitchatbot.com/api/public/oauth/meta/callback",
      state: "signed-state",
      provider: "messenger",
      isPlatformAdmin: false,
    });

    const url = new URL(urlString);
    const scopeParam = url.searchParams.get("scope") || "";
    const requestedScopes = scopeParam.split(",");

    // Approved scopes must be present:
    expect(requestedScopes).toContain("pages_messaging");
    expect(requestedScopes).toContain("pages_manage_metadata");
    expect(requestedScopes).toContain("pages_show_list");
    expect(requestedScopes).toContain("business_management");

    // Unapproved / restricted scopes must NOT be requested for regular users:
    expect(requestedScopes).not.toContain("pages_read_engagement");
    expect(requestedScopes).not.toContain("pages_manage_engagement");
    expect(requestedScopes).not.toContain("pages_manage_posts");
    expect(requestedScopes).not.toContain("read_insights");
    expect(requestedScopes).not.toContain("pages_utility_messaging");
  });

  it("includes all testing scopes for Platform Admins (App Roles) on Messenger", () => {
    const urlString = buildAuthorizeUrl({
      appId: "12345",
      redirectUri: "https://orbitchatbot.com/api/public/oauth/meta/callback",
      state: "signed-state",
      provider: "messenger",
      isPlatformAdmin: true,
      utilityMessaging: true,
    });

    const url = new URL(urlString);
    const scopeParam = url.searchParams.get("scope") || "";
    const requestedScopes = scopeParam.split(",");

    expect(requestedScopes).toContain("pages_messaging");
    expect(requestedScopes).toContain("pages_manage_metadata");
    expect(requestedScopes).toContain("pages_show_list");
    expect(requestedScopes).toContain("business_management");
    expect(requestedScopes).toContain("pages_read_engagement");
    expect(requestedScopes).toContain("pages_manage_engagement");
    expect(requestedScopes).toContain("pages_manage_posts");
    expect(requestedScopes).toContain("read_insights");
    expect(requestedScopes).toContain("pages_utility_messaging");
  });

  it("requests approved scopes for WhatsApp", () => {
    const urlString = buildAuthorizeUrl({
      appId: "12345",
      redirectUri: "https://orbitchatbot.com/api/public/oauth/meta/callback",
      state: "signed-state",
      provider: "whatsapp",
      isPlatformAdmin: false,
    });

    const url = new URL(urlString);
    const scopeParam = url.searchParams.get("scope") || "";
    const requestedScopes = scopeParam.split(",");

    expect(requestedScopes).toEqual([
      "whatsapp_business_management",
      "whatsapp_business_messaging",
      "business_management",
    ]);
  });

  it("allows regular users to get engagement scopes when explicitly enabled via env", () => {
    process.env.META_REQUEST_ENGAGEMENT_SCOPES = "true";

    const urlString = buildAuthorizeUrl({
      appId: "12345",
      redirectUri: "https://orbitchatbot.com/api/public/oauth/meta/callback",
      state: "signed-state",
      provider: "messenger",
      isPlatformAdmin: false,
    });

    const url = new URL(urlString);
    const scopeParam = url.searchParams.get("scope") || "";
    const requestedScopes = scopeParam.split(",");

    expect(requestedScopes).toContain("pages_read_engagement");
    expect(requestedScopes).toContain("pages_manage_engagement");
  });
});
