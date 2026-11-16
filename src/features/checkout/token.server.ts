// [CHECKOUT · Ahasanul] The Order Now link's token: which chat (and product)
// it is for and when it stops working, signed so nobody can make one for
// another chat. Nothing is stored; the signature is the proof.
//
// Secret: CHECKOUT_LINK_SECRET, else BYOK_ENCRYPTION_KEY, else JWT_SECRET (the
// same fallback BYOK uses), so nothing new has to be set in .env. Changing it
// makes links already sent stop working; customers then get a new button.

import { createHmac, timingSafeEqual } from "node:crypto";

import { CHECKOUT_LINK_HOURS } from "./types";

export type CheckoutClaims = {
  workspaceId: string;
  conversationId: string;
  productId: string | null;
  /** Seconds since 1970. */
  issuedAt: number;
  expiresAt: number;
};

function secret(): string {
  const s =
    process.env.CHECKOUT_LINK_SECRET?.trim() ||
    process.env.BYOK_ENCRYPTION_KEY?.trim() ||
    process.env.JWT_SECRET?.trim();
  if (!s) throw new Error("No server secret for order links (set CHECKOUT_LINK_SECRET).");
  return s;
}

function sign(body: string): string {
  return createHmac("sha256", `orbit-checkout:${secret()}`).update(body).digest("base64url");
}

export function makeCheckoutToken(
  link: { workspaceId: string; conversationId: string; productId: string | null },
  now = Date.now(),
): string {
  const issuedAt = Math.floor(now / 1000);
  const claims: CheckoutClaims = {
    ...link,
    issuedAt,
    expiresAt: issuedAt + CHECKOUT_LINK_HOURS * 3600,
  };
  const body = Buffer.from(
    JSON.stringify([
      claims.workspaceId,
      claims.conversationId,
      claims.productId,
      claims.issuedAt,
      claims.expiresAt,
    ]),
  ).toString("base64url");
  return `${body}.${sign(body)}`;
}

/** The token's claims, or why it can't be used. */
export function readCheckoutToken(
  token: string,
  now = Date.now(),
): { ok: true; claims: CheckoutClaims } | { ok: false; problem: "invalid" | "expired" } {
  const [body, mac, extra] = token.split(".");
  if (!body || !mac || extra !== undefined) return { ok: false, problem: "invalid" };
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return { ok: false, problem: "invalid" };
  }
  let parts: unknown;
  try {
    parts = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { ok: false, problem: "invalid" };
  }
  if (!Array.isArray(parts) || parts.length !== 5) return { ok: false, problem: "invalid" };
  const [workspaceId, conversationId, productId, issuedAt, expiresAt] = parts;
  if (
    typeof workspaceId !== "string" ||
    typeof conversationId !== "string" ||
    (productId !== null && typeof productId !== "string") ||
    typeof issuedAt !== "number" ||
    typeof expiresAt !== "number"
  ) {
    return { ok: false, problem: "invalid" };
  }
  if (now / 1000 > expiresAt) return { ok: false, problem: "expired" };
  return { ok: true, claims: { workspaceId, conversationId, productId, issuedAt, expiresAt } };
}

/** The public page the button opens. */
export function checkoutUrl(token: string): string {
  const base = (process.env.APP_URL || process.env.PUBLIC_APP_URL || "https://orbitchatbot.com")
    .trim()
    .replace(/\/+$/, "");
  return `${base}/checkout/${token}`;
}
