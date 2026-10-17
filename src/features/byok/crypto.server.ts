// [BYOK · Ahasanul] Storing workspace AI keys.
//
// When the server has a secret (BYOK_ENCRYPTION_KEY, else JWT_SECRET) keys are
// encrypted with it (AES-256-GCM). Without one they are stored as they are,
// the same way the platform's own provider keys are kept in platform_settings,
// so nothing has to be set up in .env. Each stored value says which it is, so
// both kinds read back. Changing the secret later makes encrypted keys
// unreadable; workspaces then enter them again.

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ENCRYPTED = "v1";
const PLAIN = "plain";

function secretKey(): Buffer | null {
  const secret = process.env.BYOK_ENCRYPTION_KEY?.trim() || process.env.JWT_SECRET?.trim();
  return secret ? createHash("sha256").update(`orbit-byok:${secret}`).digest() : null;
}

export function encryptKey(plain: string): string {
  const key = secretKey();
  if (!key) return `${PLAIN}:${Buffer.from(plain, "utf8").toString("base64")}`;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED}:${Buffer.concat([iv, tag, body]).toString("base64")}`;
}

/** The key, or null when it can't be read (secret changed, damaged value). */
export function decryptKey(stored: string): string | null {
  try {
    const [kind, payload] = stored.split(":");
    if (!payload) return null;
    if (kind === PLAIN) return Buffer.from(payload, "base64").toString("utf8");
    const key = secretKey();
    if (kind !== ENCRYPTED || !key) return null;
    const raw = Buffer.from(payload, "base64");
    const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
