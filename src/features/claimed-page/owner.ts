// [CLAIMED-PAGE · Ahasanul] Who has a page connected, for the "Connected in
// another Orbit account" warning. The Super Admin sees the workspace and the
// owner's email; everyone else only a hidden email (di***@gmail.com), enough
// for the real owner to recognise their other account without showing one
// customer's details to another.

export type ClaimOwner = { workspace: string | null; email: string | null };

/** "didar@gmail.com" → "di***@gmail.com"; null when there's nothing to show. */
export function maskEmail(email: string | null | undefined): string | null {
  const e = email?.trim();
  if (!e) return null;
  const at = e.lastIndexOf("@");
  if (at < 1) return null;
  const local = e.slice(0, at);
  const keep = local.length <= 2 ? 1 : 2;
  return `${local.slice(0, keep)}***${e.slice(at)}`;
}

/** The text after "Connected to:" for this viewer, or null. */
export function claimLabel(owner: ClaimOwner | undefined, isSuperAdmin: boolean): string | null {
  if (!owner) return null;
  if (isSuperAdmin) {
    return [owner.workspace, owner.email].filter(Boolean).join(" · ") || null;
  }
  return maskEmail(owner.email);
}
