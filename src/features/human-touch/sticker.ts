// [HUMAN-TOUCH · Ahasanul] Stickers and likes on Messenger and Instagram.
// Messenger sends a sticker (the 👍 like button included) as an "image"
// attachment, so it used to reach the AI as a customer photo and got "the
// team will check the photos". This turns it into what it means, as text.
// Safe for the browser.

/** Messenger's like button, in its three sizes. */
const LIKE_STICKERS = new Set(["369239263222822", "369239343222814", "369239383222810"]);

/** The sticker label the AI sees for any sticker other than the like. */
export const STICKER_TEXT = "[sticker]";

/** What a Messenger/Instagram message's sticker or like says, as text
 *  ("👍", "❤️" or "[sticker]"), or null when it carries none. */
export function stickerText(message: unknown): string | null {
  const m = (message ?? {}) as {
    sticker_id?: unknown;
    attachments?: { type?: unknown; payload?: { sticker_id?: unknown } }[];
  };
  const attachments = Array.isArray(m.attachments) ? m.attachments : [];
  if (attachments.some((a) => a?.type === "like_heart")) return "❤️";
  const id = m.sticker_id ?? attachments.find((a) => a?.payload?.sticker_id)?.payload?.sticker_id;
  if (id === undefined || id === null || id === "") return null;
  return LIKE_STICKERS.has(String(id)) ? "👍" : STICKER_TEXT;
}
