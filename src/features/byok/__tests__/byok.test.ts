// [BYOK · Ahasanul] Who answers with what, key encryption, and routing on a
// workspace's own keys. No database or network.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db.server", () => ({ sql: vi.fn(async () => ({ rows: [] })) }));
vi.hoisted(() => {
  process.env.BYOK_ENCRYPTION_KEY = "test-secret";
});

import { ownBrands, ownRouteFor } from "@/lib/ai-provider.server";

import { decideAccess, defaultAccess, monthStart } from "../access.server";
import { decryptKey, encryptKey } from "../crypto.server";

const base = {
  billingMode: "subscription" as const,
  subscriptionValid: true,
  subscriptionValidUntil: "2026-11-17T00:00:00.000Z",
  planActive: true,
  tokensUsed: 0,
  tokensLimit: -1,
  enforced: false,
  chosen: "own" as const,
  ownProviders: ["openai" as const],
};

describe("who answers with what", () => {
  it("keeps today's behaviour when nothing is set up", () => {
    expect(defaultAccess().effective).toBe("orbit");
    expect(decideAccess({ ...base, billingMode: "plan", ownProviders: [] }).effective).toBe(
      "orbit",
    );
  });

  it("uses own keys in Subscription mode when chosen, with a switch when Orbit is open too", () => {
    const a = decideAccess(base);
    expect([a.effective, a.can_switch]).toEqual(["own", true]);
    expect(decideAccess({ ...base, chosen: "orbit" }).effective).toBe("orbit");
  });

  it("never uses own keys on the Plan mode, after the subscription ends, or with no key", () => {
    expect(decideAccess({ ...base, billingMode: "plan" }).effective).toBe("orbit");
    expect(decideAccess({ ...base, subscriptionValid: false }).effective).toBe("orbit");
    expect(decideAccess({ ...base, ownProviders: [] }).effective).toBe("orbit");
  });

  it("turns replies off only when an admin enforces limits and the plan can't answer", () => {
    const usedUp = { ...base, chosen: "orbit" as const, tokensUsed: 100, tokensLimit: 100 };
    // Not enforced: Orbit AI as today.
    expect(decideAccess({ ...usedUp, ownProviders: [] }).effective).toBe("orbit");
    // Enforced, no own key: off, with a reason.
    const off = decideAccess({ ...usedUp, enforced: true, ownProviders: [] });
    expect(off.effective).toBe("off");
    expect(off.off_reason).toMatch(/tokens/);
    // Enforced, own keys available: falls to own keys even if Orbit was chosen.
    expect(decideAccess({ ...usedUp, enforced: true }).effective).toBe("own");
    // Plan ended.
    expect(
      decideAccess({
        ...base,
        billingMode: "plan",
        planActive: false,
        enforced: true,
        ownProviders: [],
      }).off_reason,
    ).toMatch(/ended/);
  });

  it("treats -1 as no token limit", () => {
    expect(
      decideAccess({ ...base, chosen: "orbit", tokensUsed: 10 ** 9, enforced: true }).effective,
    ).toBe("orbit");
  });

  it("counts from the first of the month, UTC", () => {
    expect(monthStart(new Date("2026-10-17T05:00:00Z"))).toBe("2026-10-01T00:00:00.000Z");
  });
});

describe("key encryption", () => {
  it("round-trips, hides the key, and rejects tampering", () => {
    const stored = encryptKey("sk-test-1234567890abcd");
    expect(stored.startsWith("v1:")).toBe(true);
    expect(stored).not.toContain("1234567890");
    expect(decryptKey(stored)).toBe("sk-test-1234567890abcd");
    expect(decryptKey(stored.slice(0, -4) + "AAAA")).toBeNull();
    expect(decryptKey("junk")).toBeNull();
  });
});

describe("key storage without a server secret", () => {
  it("stores the key as it is, like platform keys, and reads it back", () => {
    const saved = { b: process.env.BYOK_ENCRYPTION_KEY, j: process.env.JWT_SECRET };
    delete process.env.BYOK_ENCRYPTION_KEY;
    delete process.env.JWT_SECRET;
    try {
      const stored = encryptKey("sk-plain-key-9999");
      expect(stored.startsWith("plain:")).toBe(true);
      expect(decryptKey(stored)).toBe("sk-plain-key-9999");
    } finally {
      process.env.BYOK_ENCRYPTION_KEY = saved.b;
      if (saved.j !== undefined) process.env.JWT_SECRET = saved.j;
    }
  });
});

describe("routing on own keys", () => {
  const openai = { openai: { apiKey: "sk-own", baseUrl: null } };

  it("answers a brand on the workspace's provider key", () => {
    const route = ownRouteFor("brand/chatgpt", openai);
    expect(route && "attempts" in route && route.attempts[0]).toMatchObject({
      provider: "openai",
      apiKey: "sk-own",
      endpoint: "https://api.openai.com/v1/chat/completions",
    });
  });

  it("falls back to a brand the keys cover", () => {
    const route = ownRouteFor("brand/claude", openai);
    expect(
      route && "attempts" in route && route.attempts.every((a) => a.provider === "openai"),
    ).toBe(true);
  });

  it("covers every brand with one OpenRouter key", () => {
    const or = { openrouter: { apiKey: "sk-or-own", baseUrl: null } };
    expect(ownBrands(or)).toEqual([
      "chatgpt",
      "claude",
      "gemini",
      "deepseek",
      "qwen",
      "openrouter",
    ]);
    const route = ownRouteFor("brand/claude", or);
    expect(route && "attempts" in route && route.attempts[0]).toMatchObject({
      via: "openrouter",
      apiKey: "sk-or-own",
    });
  });

  it("keeps the free model local, and gives up with no keys", () => {
    expect(ownRouteFor("ollama/qwen2.5:3b", openai)).toEqual({ local: "qwen2.5:3b" });
    expect(ownRouteFor("brand/chatgpt", {})).toBeNull();
  });
});
