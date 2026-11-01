// [KNOWLEDGE-IMAGES · Ahasanul] Photos in the knowledge base. Safe for the browser.
//
// A photo is a knowledge source of kind "image": its file under
// /uploads/knowledge/, and as its content a description the AI wrote (and a
// person checked) of what it shows and the words printed on it. The AI reads
// the description like any other knowledge, and sends the photo by writing
// its tag, [photo:1a2b3c4d], in its reply. Orbit takes the tags out of the
// text and sends the photos after it.

export const IMAGE_KIND = "image";

/** Photos sent with one reply, at most. */
export const MAX_PHOTOS_PER_REPLY = 2;
/** Photos are made this many pixels on their longer side before upload. */
export const IMAGE_MAX_SIDE = 2000;
/** The upload's size once made smaller; a 2000px JPEG is well under it. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
/** Photos chosen at once in the form. */
export const MAX_IMAGES_AT_ONCE = 10;

export type KnowledgePhoto = { id: string; title: string; url: string };

/** The short code the AI uses for a photo: its id's first 8 hex digits. */
export const photoCode = (id: string) => id.replace(/-/g, "").slice(0, 8).toLowerCase();

export const photoTag = (id: string) => `[photo:${photoCode(id)}]`;

/** What a sent photo is logged as, so the AI sees in the history it was sent. */
export const sentPhotoLabel = (title: string) => `[Photo: ${title}]`;

const TAGS = /\[photo:\s*([0-9a-f]{8})\s*\]|\[handover\]/gi;

/** The reply without its tags, the photo codes it asked for (in order, at
 *  most MAX_PHOTOS_PER_REPLY) and whether it asked for the team. */
export function readReplyTags(reply: string): {
  text: string;
  codes: string[];
  handover: boolean;
} {
  const codes: string[] = [];
  let handover = false;
  const text = reply
    .replace(TAGS, (_m, code?: string) => {
      if (!code) handover = true;
      else if (!codes.includes(code.toLowerCase())) codes.push(code.toLowerCase());
      return "";
    })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, codes: codes.slice(0, MAX_PHOTOS_PER_REPLY), handover };
}

/** How the AI is told to use the photos in its knowledge. */
export const PHOTO_RULES = `PHOTOS: Some knowledge base passages are photos, marked "Photo to send: [photo:CODE]", with a description of what the photo shows and the words printed on it.
- To send a photo, put its [photo:CODE] on its own line at the end of your reply. The photo is sent after your text.
- Send one when the customer asks to see the product or a picture, or when they first ask about a product that has a photo. Send at most ${MAX_PHOTOS_PER_REPLY}, and only the ones that fit the question.
- Don't send a photo again that the conversation shows as already sent ("[Photo: …]").
- Never write a photo code any other way, and don't mention codes. Answer questions from the descriptions too.`;

/** Added when the customer sent a photo. */
export const PHOTO_TURN_RULES = `THE CUSTOMER SENT A PHOTO.
- If you can't make out what it shows (blurry, dark, too far, cut off), politely ask for a clearer, closer photo. Don't guess.
- If you can see it, say briefly what it is: the product or part, and any words on it that matter. Only what the photo clearly shows; if you aren't sure of the exact model, say what you see and don't name one.
- Prices, stock, offers, delivery and other business facts come only from the knowledge base and catalog. If what they ask isn't there, say what the photo shows, then put [handover] on its own line at the end. Don't guess or promise the answer: a team member is told to reply, and the customer gets the team's message right after yours.`;

/** escalate_reason of a reply about the customer's photo that goes to the team.
 *  Its text (what the photo shows) is sent before the handoff message. */
export const PHOTO_HANDOVER_REASON = "photo the AI couldn't answer";
