// Server-only: pick an assignee (user_id) and queue tag for a handoff.
// Rules are evaluated in priority order (ascending). First match wins.

type Rule = {
  id: string;
  is_enabled: boolean;
  match_all: boolean;
  priority: number;
  keywords: string[] | null;
  contact_tags: string[] | null;
  business_unit: string | null;
  channels: string[] | null;
  assignee_id: string | null;
  queue_tag: string | null;
  name: string;
};

export type AssignmentMatch = {
  rule_id: string;
  rule_name: string;
  assignee_id: string | null;
  queue_tag: string | null;
};

export async function resolveAssignment(
  supabase: {
    from: (t: string) => any;
  },
  input: {
    workspaceId: string;
    channel: string;
    messageText: string;
    contactId: string | null;
  },
): Promise<AssignmentMatch | null> {
  const { data: rules } = await supabase
    .from("assignment_rules")
    .select(
      "id, name, is_enabled, match_all, priority, keywords, contact_tags, business_unit, channels, assignee_id, queue_tag",
    )
    .eq("workspace_id", input.workspaceId)
    .eq("is_enabled", true)
    .order("priority", { ascending: true });

  const list: Rule[] = (rules ?? []) as Rule[];
  if (!list.length) return null;

  let contactTags: string[] = [];
  let contactBU: string | null = null;
  if (input.contactId) {
    const { data: c } = await supabase
      .from("contacts")
      .select("tags, business_unit")
      .eq("id", input.contactId)
      .maybeSingle();
    contactTags = (c?.tags ?? []) as string[];
    contactBU = (c?.business_unit ?? null) as string | null;
  }

  const text = (input.messageText || "").toLowerCase();

  for (const r of list) {
    const checks: boolean[] = [];
    const hasKw = (r.keywords?.length ?? 0) > 0;
    const hasTag = (r.contact_tags?.length ?? 0) > 0;
    const hasBU = !!r.business_unit;
    const hasCh = (r.channels?.length ?? 0) > 0;

    if (!hasKw && !hasTag && !hasBU && !hasCh) continue; // catch-all rules must specify at least channel="*"

    if (hasKw) {
      checks.push(r.keywords!.some((k) => text.includes(k.trim().toLowerCase())));
    }
    if (hasTag) {
      checks.push(r.contact_tags!.some((t) => contactTags.includes(t)));
    }
    if (hasBU) {
      checks.push((contactBU ?? "").toLowerCase() === r.business_unit!.toLowerCase());
    }
    if (hasCh) {
      checks.push(r.channels!.includes(input.channel) || r.channels!.includes("*"));
    }

    const matched = r.match_all ? checks.every(Boolean) : checks.some(Boolean);
    if (matched) {
      return {
        rule_id: r.id,
        rule_name: r.name,
        assignee_id: r.assignee_id,
        queue_tag: r.queue_tag,
      };
    }
  }
  return null;
}
