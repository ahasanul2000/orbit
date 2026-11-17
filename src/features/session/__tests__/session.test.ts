// [SESSION-EXPIRY · Ahasanul]
import jwt from "jsonwebtoken";
import { beforeEach, describe, expect, it, vi } from "vitest";

const users = new Map<string, { id: string; email: string; raw_user_meta_data: unknown }>();
vi.mock("@/lib/db.server", () => ({
  sql: vi.fn(async (_q: string, params: unknown[]) => {
    const row = users.get(String(params[0]));
    return { rows: row ? [row] : [] };
  }),
}));
vi.mock("@/lib/email-service.server", () => ({
  sendVerificationEmail: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  sendMagicLinkEmail: vi.fn(),
}));

const { createJwt, renewSession, RENEW_GRACE_DAYS, verifyJwt } = await import("@/lib/auth.server");
const { isUnauthorized } = await import("../unauthorized");

const ID = "11111111-2222-3333-4444-555555555555";
const DAY = 24 * 3600;

/** A token signed like a real one, that ran out `daysAgo` days ago. */
function tokenEndedDaysAgo(daysAgo: number, sub = ID): string {
  const real = jwt.decode(createJwt({ id: ID, email: "a@b.com" })) as { iss: string };
  const secret =
    process.env.JWT_SECRET || "4f25f50edc9a1d43cdf931dd2706d46e7d44c9aa2c417cd8be2b49e5852368ed";
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      sub,
      email: "a@b.com",
      role: "authenticated",
      iss: real.iss,
      exp: now - daysAgo * DAY,
      iat: now - 31 * DAY,
    },
    secret,
  );
}

describe("renewSession", () => {
  beforeEach(() => {
    users.clear();
    users.set(ID, { id: ID, email: "a@b.com", raw_user_meta_data: { full_name: "A" } });
  });

  it("gives a fresh 30-day token for a valid one", async () => {
    const s = await renewSession(createJwt({ id: ID, email: "a@b.com" }));
    expect(s?.user.id).toBe(ID);
    expect(verifyJwt(s!.access_token)?.sub).toBe(ID);
    const exp = (jwt.decode(s!.access_token) as { exp: number }).exp;
    expect(exp - Date.now() / 1000).toBeGreaterThan(29 * DAY);
  });

  it("renews a token that ran out within the grace days", async () => {
    const s = await renewSession(tokenEndedDaysAgo(1));
    expect(s?.user.email).toBe("a@b.com");
  });

  it("refuses one that ran out longer ago", async () => {
    expect(await renewSession(tokenEndedDaysAgo(RENEW_GRACE_DAYS + 1))).toBeNull();
  });

  it("refuses a token signed with another secret", async () => {
    const forged = jwt.sign(
      { sub: ID, exp: Math.floor(Date.now() / 1000) + DAY },
      "not-our-secret",
    );
    expect(await renewSession(forged)).toBeNull();
    expect(await renewSession("garbage")).toBeNull();
  });

  it("refuses a user who no longer exists", async () => {
    users.clear();
    expect(await renewSession(createJwt({ id: ID, email: "a@b.com" }))).toBeNull();
  });
});

describe("isUnauthorized", () => {
  it("spots the server's login errors only", () => {
    expect(isUnauthorized(new Error("Unauthorized: Invalid token"))).toBe(true);
    expect(isUnauthorized(new Error("Unauthorized: Bearer token required"))).toBe(true);
    expect(isUnauthorized(new Error("Only workspace owners can see this"))).toBe(false);
    expect(isUnauthorized(null)).toBe(false);
  });
});
