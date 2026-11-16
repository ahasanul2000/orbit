// [CLAIMED-PAGE · Ahasanul] Who has a page connected, for the "Connected in
// another Orbit account" warning. Everyone sees the workspace's name, so the
// real owner recognises their other account; only the Super Admin also sees
// the owner's email (no contact details for anyone else).

export type ClaimOwner = { workspace: string | null; email: string | null };

/** The text after "Connected to:" for this viewer, or null. */
export function claimLabel(owner: ClaimOwner | undefined, isSuperAdmin: boolean): string | null {
  if (!owner) return null;
  const parts = isSuperAdmin ? [owner.workspace, owner.email] : [owner.workspace];
  return parts.filter(Boolean).join(" · ") || null;
}
