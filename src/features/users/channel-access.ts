// [ROLE-FIX · Ahasanul] Which channels a workspace member works on. No imports,
// so the webhook can use it without pulling in the sidebar's navigation.

type ChannelMember = {
  role?: string | null;
  permissions?: { inbox?: boolean } | null;
  assigned_channels?: unknown;
};

/** The owner hears about every channel; a helper only about assigned ones. */
export function hearsAboutChannel(member: ChannelMember, integrationId: string): boolean {
  if (member.role === "owner") return true;
  if (member.permissions?.inbox === false) return false;
  return (
    Array.isArray(member.assigned_channels) && member.assigned_channels.includes(integrationId)
  );
}
