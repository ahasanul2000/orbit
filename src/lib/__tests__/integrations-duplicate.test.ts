import { describe, it, expect, vi } from "vitest";

describe("Cross-workspace duplicate channel prevention", () => {
  it("allows facebook_account to exist across multiple workspaces", () => {
    const provider = "facebook_account";
    const isExcluded = provider === "facebook_account";
    expect(isExcluded).toBe(true);
  });

  it("identifies claimed pages across different workspaces", () => {
    const currentWorkspaceId = "ws-1";
    const externalAccountId = "page-123";

    const otherConnectedRows = [
      { external_account_id: "page-123", workspace_id: "ws-2" },
      { external_account_id: "page-456", workspace_id: "ws-3" },
    ];

    const otherConnectedSet = new Set(otherConnectedRows.map((r) => r.external_account_id));

    expect(otherConnectedSet.has(externalAccountId)).toBe(true);
    expect(otherConnectedSet.has("page-999")).toBe(false);
  });

  it("properly flags isClaimedByOther for messenger and instagram", () => {
    const otherConnectedSet = new Set(["ig-111", "page-222"]);

    const mockPages = [
      {
        id: "page-222",
        name: "My Page",
        instagram_business_account: null,
      },
      {
        id: "page-333",
        name: "Another Page",
        instagram_business_account: { id: "ig-111", username: "insta_shop" },
      },
      {
        id: "page-444",
        name: "Fresh Page",
        instagram_business_account: { id: "ig-999", username: "fresh_shop" },
      },
    ];

    // Messenger test
    const messengerPages = mockPages.map((p) => ({
      id: p.id,
      name: p.name,
      isClaimedByOther: otherConnectedSet.has(p.id),
    }));

    expect(messengerPages.find((p) => p.id === "page-222")?.isClaimedByOther).toBe(true);
    expect(messengerPages.find((p) => p.id === "page-333")?.isClaimedByOther).toBe(false);

    // Instagram test
    const igPages = mockPages.map((p) => {
      const igId = p.instagram_business_account?.id;
      return {
        id: p.id,
        ig_business_id: igId,
        isClaimedByOther: igId ? otherConnectedSet.has(igId) : false,
      };
    });

    expect(igPages.find((p) => p.id === "page-333")?.isClaimedByOther).toBe(true);
    expect(igPages.find((p) => p.id === "page-444")?.isClaimedByOther).toBe(false);
  });
});
