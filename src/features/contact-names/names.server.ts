// [CONTACT-NAMES · Ahasanul] Messenger and Instagram webhooks carry only an id, so
// a contact can start as "messenger 4233". This swaps that for the customer's
// real name once we can find it. A name anyone typed in is never touched.

import { sql } from "@/lib/db.server";
import { profileName, usableName } from "@/features/human-touch/human-touch.server";

/** Only the exact form we generate, so "Messenger Rahim" stays. */
export function isPlaceholderName(name: string | null | undefined): boolean {
  return /^(messenger|instagram|whatsapp|tiktok) \S{1,4}$/i.test((name ?? "").trim());
}

/** The name this customer used when commenting on the Page's posts. */
async function nameFromComments(workspaceId: string, senderId: string): Promise<string | null> {
  const { rows } = await sql<{ sender_name: string | null }>(
    `select sender_name from public.social_comments
      where workspace_id = $1 and sender_id = $2 and not is_from_page and sender_name is not null
      order by created_at desc limit 5`,
    [workspaceId, senderId],
  );
  for (const row of rows) {
    const name = row.sender_name === "User" ? null : usableName(row.sender_name);
    if (name) return name;
  }
  return null;
}

/** Gives a placeholder contact its real name, if one can be found, and returns
 *  the contact as it now stands. Never fails the message it runs for. */
export async function withRealName<T extends { id: string; full_name: string }>(
  contact: T,
  who: {
    workspaceId: string;
    provider: string;
    threadId: string;
    token?: string | null;
    /** A name that came with the message. */
    known?: string | null;
  },
): Promise<T> {
  if (!isPlaceholderName(contact.full_name)) return contact;
  try {
    const name =
      usableName(who.known) ??
      (await profileName({
        provider: who.provider as "messenger",
        creds: { access_token: who.token ?? undefined },
        recipient: who.threadId,
      })) ??
      (await nameFromComments(who.workspaceId, who.threadId));
    if (!name) return contact;
    // Only while it is still the placeholder: someone may have just typed one in.
    await sql(`update public.contacts set full_name = $1, updated_at = now() where id = $2 and full_name = $3`, [
      name,
      contact.id,
      contact.full_name,
    ]);
    return { ...contact, full_name: name };
  } catch (error) {
    console.warn("[contact-names] couldn't look up a name", error);
    return contact;
  }
}

/** Names found by an inbox sync, for contacts still on a placeholder. Sync skips
 *  messages the webhook already saved, so its names would otherwise never land.
 *  It runs every few seconds: one read, and writes only when something matches. */
export async function fillNamesFromSync(
  workspaceId: string,
  provider: "messenger" | "instagram",
  threads: Array<{ threadId: string; name?: string | null }>,
): Promise<void> {
  const names = new Map<string, string>();
  for (const t of threads) {
    const name = usableName(t.name);
    if (name) names.set(t.threadId, name);
  }
  if (names.size === 0) return;
  const key = provider === "messenger" ? "psid" : "ig_user_id";
  try {
    const { rows } = await sql<{ id: string; full_name: string; thread: string }>(
      `select id, full_name, custom_fields->>$2 as thread from public.contacts
        where workspace_id = $1 and full_name ~* '^(messenger|instagram) [^ ]{1,4}$'
          and custom_fields->>$2 = any($3::text[])`,
      [workspaceId, key, [...names.keys()]],
    );
    for (const row of rows) {
      await sql(`update public.contacts set full_name = $1, updated_at = now() where id = $2 and full_name = $3`, [
        names.get(row.thread),
        row.id,
        row.full_name,
      ]);
    }
  } catch (error) {
    console.warn("[contact-names] couldn't save names from sync", error);
  }
}
