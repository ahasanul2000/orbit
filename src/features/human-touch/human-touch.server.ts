// [HUMAN-TOUCH · Ahasanul] Makes an automatic reply feel like a person typing.
// Called from each channel's reply flow (Meta webhook, Meta inbox sync, Web
// Chat):
//
//   const touch = await prepareHumanTouch(agent.id, channel); // seen + typing…
//   systemPrompt: humanTouchPrompt(agent.system_prompt, touch),
//   await deliverWithHumanTouch(touch, reply, (part) => send(part));
//
// Nothing here ever throws or stops a reply: on any problem the reply goes out
// as it always did.

import { sql } from "@/lib/db.server";
import { graphGet, graphPost } from "@/lib/meta.server";

import {
  callableNumbers,
  DEFAULT_HUMAN_TOUCH,
  plainText,
  splitReply,
  typingPause,
  type HumanTouch,
} from "./types";

export type ReplyChannel = {
  provider: "messenger" | "instagram" | "whatsapp" | "webchat";
  /** The Page's credentials (Messenger/Instagram), for typing and the name. */
  creds?: { access_token?: string; page_id?: string; ig_business_id?: string };
  /** The customer's id on the channel (PSID / IGSID). */
  recipient?: string;
  /** The contact's saved name, if it is a real one. */
  knownName?: string | null;
};

export type HumanTouchTurn = {
  settings: HumanTouch;
  name: string | null;
  /** What the Page says about itself on Facebook, so the AI knows whose Page it is. */
  page?: PageInfo | null;
  startedAt: number;
  channel: ReplyChannel;
};

export type PageInfo = {
  name: string;
  category?: string;
  about?: string;
  phone?: string;
  address?: string;
  website?: string;
};

/** Longest a reply is held back in total, so Meta gets its webhook answer in time. */
const MAX_TOTAL_WAIT = 7000;
/** Longest pause between two parts of a split reply. */
const MAX_GAP = 2500;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getHumanTouch(agentId: string): Promise<HumanTouch> {
  try {
    const { rows } = await sql<HumanTouch>(
      `select address_by_name, typing_delay, split_messages
         from public.agent_human_touch where agent_id = $1 limit 1`,
      [agentId],
    );
    return rows[0] ?? DEFAULT_HUMAN_TOUCH;
  } catch {
    return DEFAULT_HUMAN_TOUCH; // table not migrated yet
  }
}

/* ---------------- The customer's name ---------------- */

// Names saved before we knew them ("messenger 1234", "Website visitor 12ab").
const PLACEHOLDER = /^(messenger|instagram|whatsapp|facebook|tiktok|website visitor)\b/i;

export function usableName(name: string | null | undefined): string | null {
  const n = (name ?? "").replace(/\s+/g, " ").trim();
  if (!n || PLACEHOLDER.test(n) || !/\p{L}/u.test(n)) return null;
  return n.slice(0, 60);
}

const NAME_TTL = 6 * 60 * 60_000;
const NAME_CACHE_MAX = 5000;
const nameCache = new Map<string, { name: string | null; at: number }>();

/** The customer's name from their Facebook / Instagram profile, cached. */
export async function profileName(channel: ReplyChannel): Promise<string | null> { // [CONTACT-NAMES · Ahasanul] exported
  const token = channel.creds?.access_token;
  const id = channel.recipient;
  if (!token || !id || (channel.provider !== "messenger" && channel.provider !== "instagram")) {
    return null;
  }
  const key = `${channel.provider}:${id}`;
  const hit = nameCache.get(key);
  if (hit && Date.now() - hit.at < NAME_TTL) return hit.name;

  let name: string | null = null;
  try {
    const fields = channel.provider === "messenger" ? "first_name,last_name" : "name";
    const r = await graphGet(`/${encodeURIComponent(id)}?fields=${fields}`, token);
    if (r.ok) {
      name = usableName(
        channel.provider === "messenger"
          ? [r.body?.first_name, r.body?.last_name].filter(Boolean).join(" ")
          : r.body?.name,
      );
    }
  } catch {
    name = null;
  }
  if (nameCache.size >= NAME_CACHE_MAX) {
    nameCache.delete(nameCache.keys().next().value as string);
  }
  nameCache.set(key, { name, at: Date.now() });
  return name;
}

/* ---------------- The Page itself ---------------- */

const PAGE_TTL = 6 * 60 * 60_000;
const pageCache = new Map<string, { page: PageInfo | null; at: number }>();

/** One line of Page text, tidied and kept short. */
const tidy = (v: unknown, max = 300): string | undefined => {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").replace(/"/g, "'").trim() : "";
  return s ? s.slice(0, max) : undefined;
};

async function savedPageName(pageId: string): Promise<PageInfo | null> {
  try {
    const { rows } = await sql<{ name: string | null }>(
      `select metadata->>'display_name' as name from public.integrations
        where credentials->>'page_id' = $1 and metadata->>'display_name' is not null limit 1`,
      [pageId],
    );
    const name = tidy(rows[0]?.name, 100);
    return name ? { name } : null;
  } catch {
    return null;
  }
}

/** The Page's public profile on Facebook (name, category, about, phone,
 *  address, website), cached. Falls back to the saved Page name. AI Posts
 *  reads it too, to know what the business is. */
export async function pageInfo(channel: ReplyChannel): Promise<PageInfo | null> {
  const token = channel.creds?.access_token;
  const pageId = channel.creds?.page_id;
  if (!token || !pageId || (channel.provider !== "messenger" && channel.provider !== "instagram")) {
    return null;
  }
  const hit = pageCache.get(pageId);
  if (hit && Date.now() - hit.at < PAGE_TTL) return hit.page;

  let page: PageInfo | null = null;
  try {
    const r = await graphGet(
      `/${encodeURIComponent(pageId)}?fields=name,category,about,description,phone,single_line_address,website`,
      token,
    );
    const name = r.ok ? tidy(r.body?.name, 100) : undefined;
    if (name) {
      page = {
        name,
        category: tidy(r.body?.category, 80),
        about: tidy(r.body?.about) ?? tidy(r.body?.description),
        phone: tidy(r.body?.phone, 40),
        address: tidy(r.body?.single_line_address, 200),
        website: tidy(r.body?.website, 200),
      };
    }
  } catch {
    page = null;
  }
  // Some Pages don't share their profile with the app; the name saved when
  // the Page was connected still tells the AI whose Page this is.
  if (!page) page = await savedPageName(pageId);
  if (pageCache.size >= NAME_CACHE_MAX) {
    pageCache.delete(pageCache.keys().next().value as string);
  }
  pageCache.set(pageId, { page, at: Date.now() });
  return page;
}

/* ---------------- Typing ---------------- */

/** Marks the message seen and shows "typing…" (Messenger, Instagram). */
async function showTyping(channel: ReplyChannel, withSeen: boolean): Promise<void> {
  const { creds, recipient, provider } = channel;
  const pageId = creds?.page_id ?? creds?.ig_business_id;
  if (!creds?.access_token || !pageId || !recipient) return;
  if (provider !== "messenger" && provider !== "instagram") return;
  try {
    const path = `/${pageId}/messages`;
    if (withSeen) {
      await graphPost(path, creds.access_token, {
        recipient: { id: recipient },
        sender_action: "mark_seen",
      });
    }
    await graphPost(path, creds.access_token, {
      recipient: { id: recipient },
      sender_action: "typing_on",
    });
  } catch {
    // Only a nicety; the reply goes out regardless.
  }
}

/** Where the customer sees "typing…", so a pause looks natural. */
const showsTyping = (c: ReplyChannel) =>
  c.provider === "messenger" || c.provider === "instagram" || c.provider === "webchat";

/* ---------------- The turn ---------------- */

/** Call before the AI runs: reads the agent's switches, shows "typing…" and
 *  looks up the customer's name. */
export async function prepareHumanTouch(
  agentId: string,
  channel: ReplyChannel,
  opts: { typing?: boolean } = {},
): Promise<HumanTouchTurn> {
  const startedAt = Date.now();
  const settings = await getHumanTouch(agentId);
  if (settings.typing_delay && opts.typing !== false) void showTyping(channel, true);
  const pagePromise = pageInfo(channel);
  let name: string | null = null;
  if (settings.address_by_name) {
    name = usableName(channel.knownName) ?? (await profileName(channel));
  }
  return { settings, name, page: await pagePromise, startedAt, channel };
}

/** The agent's prompt plus what this turn needs: how to address the customer,
 *  and to put a blank line between separate thoughts (so they split well). */
export function humanTouchPrompt(
  systemPrompt: string | null | undefined,
  turn: HumanTouchTurn,
): string {
  const base = systemPrompt ?? "";
  if (!base.trim()) return base;
  const extra: string[] = [];
  if (turn.page) {
    const p = turn.page;
    extra.push(
      [
        `This conversation is on the Facebook Page "${p.name}"${p.category ? ` (${p.category})` : ""}. From the Page's Facebook profile:`,
        p.about && `- About: ${p.about}`,
        p.phone && `- Phone: ${p.phone}`,
        p.address && `- Address: ${p.address}`,
        p.website && `- Website: ${p.website}`,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
  if (turn.name) {
    extra.push(
      [
        `The customer's name is "${turn.name.replace(/"/g, "'")}".`,
        `- If it is clearly a man's name, address him as "Sir" (স্যার in Bangla script); if clearly a woman's name, as "Ma'am" (ম্যাম). If you can't tell, use neither. This replaces any earlier rule about sir or madam.`,
        `- Use it in your first reply and only now and then after that, never in every message.`,
        `- Never say how you know their name or comment on it.`,
      ].join("\n"),
    );
  }
  if (turn.settings.split_messages && turn.channel.provider !== "webchat") {
    extra.push(
      "Write the way people text: when you say two different things, put a blank line between them.",
    );
  }
  return extra.length ? `${base}\n\n${extra.join("\n\n")}` : base;
}

/** Holds a reply back for as long as a person would take to type it, less
 *  the time already spent thinking. */
export async function humanPause(turn: HumanTouchTurn, text: string): Promise<void> {
  if (!turn.settings.typing_delay || !showsTyping(turn.channel)) return;
  const wait = typingPause(text) - (Date.now() - turn.startedAt);
  if (wait > 0) await sleep(Math.min(wait, MAX_TOTAL_WAIT));
}

/** Sends the reply: split into short messages if switched on, each after a
 *  natural "typing…" pause. `send` is the channel's own send-and-save. */
export async function deliverWithHumanTouch(
  turn: HumanTouchTurn,
  reply: string,
  send: (text: string) => Promise<unknown>,
): Promise<void> {
  const text = callableNumbers(plainText(reply));
  const parts = turn.settings.split_messages ? splitReply(text) : [text];
  const pausing = turn.settings.typing_delay && showsTyping(turn.channel);
  let budget = MAX_TOTAL_WAIT;
  for (const [i, part] of parts.entries()) {
    if (pausing) {
      if (i > 0) void showTyping(turn.channel, false);
      const want =
        i === 0
          ? typingPause(part) - (Date.now() - turn.startedAt)
          : Math.min(typingPause(part), MAX_GAP);
      const wait = Math.max(0, Math.min(want, budget));
      budget -= wait;
      if (wait > 0) await sleep(wait);
    }
    await send(part);
  }
}
