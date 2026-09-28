// Turning the model's answer into something the page can trust. Pure functions
// only, so they can be tested without a model or a database.

import { MAX_CAPTION_LENGTH, PLATFORMS, type Platform, type PostDraft } from "./types";

/** What to do about the image for this draft. */
export type ImageAction = "new" | "keep" | "uploaded" | "none";

export type ModelDraft = {
  caption: string;
  imageAction: ImageAction;
  imagePrompt: string | null;
  platforms: Platform[];
  scheduledAt: string | null;
};

export type ModelAnswer = { reply: string; draft: ModelDraft | null };

/** Models asked for JSON still wrap it in prose or code fences now and then,
 *  so take the outermost object rather than trusting the whole string. */
export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // fall through to the scan below
  }
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    return null;
  }
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizePlatforms(value: unknown): Platform[] {
  if (!Array.isArray(value)) return ["facebook"];
  const picked = PLATFORMS.filter((p) =>
    value.some((v) => typeof v === "string" && v.toLowerCase().includes(p)),
  );
  return picked.length ? picked : ["facebook"];
}

/** A suggested time is only useful if it is real and still ahead of us. */
export function normalizeScheduledAt(value: unknown, now: Date = new Date()): string | null {
  const raw = asString(value);
  if (!raw) return null;
  const at = new Date(raw);
  if (Number.isNaN(at.getTime())) return null;
  if (at.getTime() <= now.getTime()) return null;
  return at.toISOString();
}

/** Tomorrow at 19:00 in the user's time zone — an evening slot, when people
 *  scroll most — for when the model suggests no usable time. */
export function defaultPostTime(now: Date, timeZone: string): string {
  const parts = (date: Date) =>
    Object.fromEntries(
      new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
        .formatToParts(date)
        .map((p) => [p.type, Number(p.value)]),
    ) as Record<string, number>;

  // The zone's offset right now: its wall clock read as if it were UTC,
  // minus the real instant.
  const wall = parts(now);
  const offset =
    Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute) - now.getTime();
  const target = Date.UTC(wall.year, wall.month - 1, wall.day + 1, 19, 0) - offset;
  return new Date(Math.round(target / 60_000) * 60_000).toISOString();
}

function normalizeImageAction(
  value: unknown,
  hasUpload: boolean,
  hasPrevious: boolean,
): ImageAction {
  const raw = typeof value === "string" ? value.toLowerCase() : "";
  if (raw === "uploaded") return hasUpload ? "uploaded" : "none";
  if (raw === "keep") return hasPrevious ? "keep" : "none";
  if (raw === "new" || raw === "none") return raw;
  // Unknown: a photo the user just sent is almost certainly meant for the post.
  return hasUpload ? "uploaded" : "none";
}

/** Reads the model's JSON answer. When the model ignored the format entirely,
 *  its text is still shown as the reply so the user is never left with nothing. */
export function parseModelAnswer(
  text: string,
  opts: { hasUpload: boolean; hasPreviousImage: boolean; now?: Date },
): ModelAnswer {
  const parsed = extractJsonObject(text) as Record<string, unknown> | null;
  if (!parsed || typeof parsed !== "object") {
    return { reply: text.trim() || "Sorry, I couldn't write that. Please try again.", draft: null };
  }

  const reply = asString(parsed.reply) ?? "";
  const rawDraft = parsed.draft as Record<string, unknown> | null | undefined;
  const caption = rawDraft ? asString(rawDraft.caption) : null;

  if (!rawDraft || !caption) {
    return { reply: reply || "Tell me what the post should be about.", draft: null };
  }

  const imageAction = normalizeImageAction(rawDraft.image, opts.hasUpload, opts.hasPreviousImage);

  return {
    reply: reply || "Here is a draft.",
    draft: {
      caption: caption.slice(0, MAX_CAPTION_LENGTH),
      imageAction,
      imagePrompt: imageAction === "new" ? asString(rawDraft.image_prompt) : null,
      platforms: normalizePlatforms(rawDraft.platforms),
      scheduledAt: normalizeScheduledAt(rawDraft.scheduled_at, opts.now),
    },
  };
}

/** The draft as history for the next turn, so "make it shorter" or "change the
 *  picture" has something to refer to. The image itself is not resent. */
export function draftForHistory(draft: PostDraft): string {
  return JSON.stringify({
    caption: draft.caption,
    has_image: Boolean(draft.image_url),
    image_prompt: draft.image_prompt,
    platforms: draft.platforms,
    scheduled_at: draft.scheduled_at,
  });
}
