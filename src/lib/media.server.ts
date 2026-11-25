// Server-only helpers for inbound media (images, video, audio, documents).
//
// Three jobs live here so the webhook stays readable:
//   1. Turn a provider's payload into a MediaAttachment (WhatsApp hands us an
//      id we must exchange for bytes; Messenger/Instagram hand us a URL).
//   2. Copy the bytes into our own storage, because the URLs Meta returns
//      expire and an archived conversation would otherwise show broken images.
//   3. Build the request content that lets a vision model read the media.
//
// Note on (3): Google's OpenAI-compatible endpoint rejects a "video_url" part
// but accepts video inside an "image_url" part — verified against
// gemini-3.6-flash, which correctly described a test clip sent that way. So
// one part type carries both images and video, and the same code path works
// for any OpenAI-compatible provider we point VISION_MODEL at later.

import { readFile, stat } from "node:fs/promises";
import path from "node:path";

import { isLocalModelId, resolveAiModel } from "@/lib/ai-provider.server";

const BUCKET = "message-media";

export type MediaKind = "image" | "video" | "audio" | "file";

export type MediaAttachment = {
  type: MediaKind;
  url: string;
  name?: string;
  mime?: string;
  /** Seconds, when the provider tells us. Used to skip over-long video. */
  durationSec?: number;
  /** [VOICE · Ahasanul] What a voice message said. */
  transcript?: string;
  /** [VOICE · Ahasanul] The AI listened but couldn't make out the speech. */
  voiceUnclear?: boolean;
};

let runtimeEnvLoaded = false;
function ensureEnv() {
  if (runtimeEnvLoaded) return;
  runtimeEnvLoaded = true;
  try {
    process.loadEnvFile?.();
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (code !== "ENOENT") console.error("[media] could not load runtime .env", error);
  }
}

function envNumber(name: string, fallback: number): number {
  ensureEnv();
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

/** Model that answers when a message carries media. Config, not code, so it
 *  can be repointed (another Gemini, or an OpenRouter id) without a deploy. */
export function visionModel(): string {
  ensureEnv();
  return process.env.VISION_MODEL?.trim() || "google/gemini-3.6-flash";
}

export function videoModel(): string {
  ensureEnv();
  return process.env.VIDEO_MODEL?.trim() || visionModel();
}

/** Longer clips are stored and playable, but not sent to the model — a long
 *  video costs real money and is rarely what a support question needs. */
export function maxVideoSeconds(): number {
  return envNumber("MAX_VIDEO_SECONDS", 60);
}

export function maxMediaBytes(): number {
  return envNumber("MAX_MEDIA_MB", 25) * 1024 * 1024;
}

export function mediaKindFromMime(mime?: string | null): MediaKind {
  const m = (mime ?? "").toLowerCase();
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("audio/")) return "audio";
  return "file";
}

function extensionFor(mime?: string | null): string {
  const m = (mime ?? "").toLowerCase();
  const known: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/3gpp": "3gp",
    "audio/mpeg": "mp3",
    "audio/ogg": "ogg",
    "application/pdf": "pdf",
  };
  if (known[m]) return known[m];
  const guess = m.split("/")[1]?.replace(/[^a-z0-9]/g, "");
  return guess && guess.length <= 5 ? guess : "bin";
}

/* ------------------------------------------------------------------ */
/*  1. Provider payload → attachment                                   */
/* ------------------------------------------------------------------ */

/** WhatsApp sends a media id, never a URL. Exchanging it costs one Graph call
 *  for the location and a second, authenticated one for the bytes. */
export async function fetchWhatsAppMedia(
  mediaId: string,
  accessToken: string,
): Promise<{ bytes: Uint8Array; mime: string } | null> {
  try {
    const metaRes = await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!metaRes.ok) {
      console.error("[media] whatsapp media lookup failed", mediaId, metaRes.status);
      return null;
    }
    const meta = (await metaRes.json()) as { url?: string; mime_type?: string };
    if (!meta.url) return null;

    // The CDN link only serves with the same bearer token attached.
    const fileRes = await fetch(meta.url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!fileRes.ok) {
      console.error("[media] whatsapp media download failed", mediaId, fileRes.status);
      return null;
    }
    const buf = new Uint8Array(await fileRes.arrayBuffer());
    if (buf.byteLength > maxMediaBytes()) {
      console.warn("[media] whatsapp media over size cap, skipped", mediaId, buf.byteLength);
      return null;
    }
    return { bytes: buf, mime: meta.mime_type ?? "application/octet-stream" };
  } catch (error) {
    console.error("[media] whatsapp media error", mediaId, error);
    return null;
  }
}

// [MEDIA-URL · Ahasanul] Our own stored media is saved as a relative link
// ("/uploads/<bucket>/…"), which fetch() can't open on the server. Those files
// are read straight from public/uploads, where the storage client writes them
// and the /uploads route serves them from.
const UPLOAD_ROOT = path.resolve(process.cwd(), "public", "uploads");
const UPLOAD_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  aac: "audio/aac",
  amr: "audio/amr",
  m4a: "audio/mp4",
  pdf: "application/pdf",
};

async function readUpload(url: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  const rel = decodeURIComponent(url.split(/[?#]/)[0].replace(/^\/uploads\//, ""));
  const file = path.resolve(UPLOAD_ROOT, rel);
  // Never outside public/uploads.
  if (!file.startsWith(UPLOAD_ROOT + path.sep)) return null;
  try {
    const info = await stat(file);
    if (!info.isFile()) return null;
    if (info.size > maxMediaBytes()) {
      console.warn("[media] over size cap, skipped", info.size);
      return null;
    }
    const ext = file.split(".").pop()?.toLowerCase() ?? "";
    return {
      bytes: new Uint8Array(await readFile(file)),
      mime: UPLOAD_TYPES[ext] ?? "application/octet-stream",
    };
  } catch (error) {
    console.error("[media] stored file not readable", url.slice(0, 120), error);
    return null;
  }
}

export async function downloadUrl(url: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (url.startsWith("/uploads/")) return readUpload(url);
  try {
    const res = await fetch(url);
    if (!res.ok) {
      console.error("[media] download failed", res.status, url.slice(0, 120));
      return null;
    }
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > maxMediaBytes()) {
      console.warn("[media] over size cap, skipped", buf.byteLength);
      return null;
    }
    return { bytes: buf, mime: res.headers.get("content-type") ?? "application/octet-stream" };
  } catch (error) {
    console.error("[media] download error", error);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*  2. Bytes → our own storage                                         */
/* ------------------------------------------------------------------ */

type StorageClient = {
  storage: {
    from: (bucket: string) => {
      upload: (
        path: string,
        body: Uint8Array,
        opts?: { contentType?: string; upsert?: boolean },
      ) => Promise<{ error: { message: string } | null }>;
      getPublicUrl: (path: string) => { data: { publicUrl: string } };
    };
  };
};

/** Copies media we received into our own bucket and returns the durable URL.
 *  Returns null on failure so the caller can fall back to the provider URL —
 *  a short-lived image still beats losing the message. */
export async function storeMedia(
  orbit: StorageClient,
  workspaceId: string,
  messageExternalId: string,
  file: { bytes: Uint8Array; mime: string },
  index = 0,
): Promise<string | null> {
  const safeId = messageExternalId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60) || `${Date.now()}`;
  const path = `${workspaceId}/${safeId}-${index}.${extensionFor(file.mime)}`;
  try {
    const { error } = await orbit.storage
      .from(BUCKET)
      .upload(path, file.bytes, { contentType: file.mime, upsert: true });
    if (error) {
      console.error("[media] upload failed", path, error.message);
      return null;
    }
    return orbit.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  } catch (error) {
    console.error("[media] upload error", path, error);
    return null;
  }
}

/** One step for the common case: take whatever the provider gave us, get the
 *  bytes, keep our own copy, and hand back the attachment to record. */
export async function ingestAttachment(
  orbit: StorageClient,
  opts: {
    workspaceId: string;
    messageExternalId: string;
    index: number;
    /** WhatsApp path: exchange this id for bytes. */
    whatsappMediaId?: string;
    accessToken?: string;
    /** Messenger/Instagram path: the CDN url they handed us. */
    sourceUrl?: string;
    mime?: string;
    name?: string;
    durationSec?: number;
  },
): Promise<MediaAttachment | null> {
  let file: { bytes: Uint8Array; mime: string } | null = null;

  if (opts.whatsappMediaId && opts.accessToken) {
    file = await fetchWhatsAppMedia(opts.whatsappMediaId, opts.accessToken);
  } else if (opts.sourceUrl) {
    file = await downloadUrl(opts.sourceUrl);
  }

  // Nothing downloadable, but a provider URL is better than dropping the
  // message entirely — the inbox can still show it until the link expires.
  if (!file) {
    if (!opts.sourceUrl) return null;
    return {
      type: mediaKindFromMime(opts.mime),
      url: opts.sourceUrl,
      name: opts.name,
      mime: opts.mime,
      durationSec: opts.durationSec,
    };
  }

  const mime = opts.mime ?? file.mime;
  const stored = await storeMedia(
    orbit,
    opts.workspaceId,
    opts.messageExternalId,
    { bytes: file.bytes, mime },
    opts.index,
  );

  return {
    type: mediaKindFromMime(mime),
    url: stored ?? opts.sourceUrl ?? "",
    name: opts.name,
    mime,
    durationSec: opts.durationSec,
  };
}

/* ------------------------------------------------------------------ */
/*  3. Attachment → model request                                      */
/* ------------------------------------------------------------------ */

export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

/** True when the model should look at this attachment rather than just store
 *  it: images always, video only when short enough to be worth the tokens. */
export function isReadableByModel(a: MediaAttachment): boolean {
  if (a.type === "image") return true;
  if (a.type === "video") {
    return a.durationSec == null || a.durationSec <= maxVideoSeconds();
  }
  return false;
}

/** Which model answers a turn that carries media.
 *
 *  Only a self-hosted model is swapped out, because it cannot see an image at
 *  all and would otherwise reply that it does not know what was sent. A
 *  business that deliberately chose a cloud model keeps it: that model can
 *  already read the attachment, and quietly upgrading it would cost more than
 *  the model they picked.
 */
export async function modelForMediaTurn(
  agentModel: string,
  attachments: MediaAttachment[],
): Promise<{ model: string; canReadMedia: boolean }> {
  if (!isLocalModelId(agentModel)) return { model: agentModel, canReadMedia: true };

  const readable = attachments.filter(isReadableByModel);
  if (readable.length === 0) return { model: agentModel, canReadMedia: false };

  const candidate = readable.some((a) => a.type === "video") ? videoModel() : visionModel();
  try {
    await resolveAiModel(candidate);
    return { model: candidate, canReadMedia: true };
  } catch {
    // The vision provider is switched off, has no key, or failed its model
    // check. Answering on the agent's own model and saying the photo cannot
    // be seen beats leaving the customer with no reply at all.
    return { model: agentModel, canReadMedia: false };
  }
}

async function asDataUri(url: string, mime?: string): Promise<string | null> {
  const file = await downloadUrl(url);
  if (!file) return null;
  const type = mime ?? file.mime;
  return `data:${type};base64,${Buffer.from(file.bytes).toString("base64")}`;
}

/** Builds the user turn for a message that carries media. Media travels as a
 *  data URI rather than a link so the model never has to reach our storage. */
export async function buildMediaContent(
  text: string,
  attachments: MediaAttachment[],
  /** False when the answering model cannot look at media, so the attachments
   *  are described in words instead of embedded. */
  canReadMedia = true,
): Promise<ContentPart[]> {
  const parts: ContentPart[] = [];
  const readable = canReadMedia ? attachments.filter(isReadableByModel) : [];
  const skipped = canReadMedia
    ? attachments.filter((a) => !isReadableByModel(a))
    : attachments;

  for (const a of readable) {
    if (!a.url) continue;
    const dataUri = await asDataUri(a.url, a.mime);
    if (dataUri) parts.push({ type: "image_url", image_url: { url: dataUri } });
  }

  // Tell the model what it is looking at, and what it is not, so it answers
  // about the long video instead of pretending it watched it.
  const notes: string[] = [];
  if (text.trim()) notes.push(text.trim());
  if (readable.some((a) => a.type === "image")) {
    notes.push(
      "[The customer sent a product/item image. Visually inspect the image, match it against the Inventory & Services catalog, and ask the customer to confirm if that is the product they are asking about.]",
    );
  }
  if (parts.length === 0 && attachments.length > 0) {
    notes.push("[The customer sent media that could not be read. Ask them to describe it.]");
  }
  for (const a of skipped) {
    if (a.type === "video") {
      notes.push(
        `[The customer sent a ${Math.round(a.durationSec ?? 0)}s video, too long to watch. Say a colleague will review it.]`,
      );
    } else if (a.type === "audio" && a.voiceUnclear) {
      // [VOICE · Ahasanul]
      notes.push("[The customer sent a voice message that couldn't be made out. Politely ask them to send it again or type it.]");
    } else if (a.type === "audio") {
      notes.push("[The customer sent a voice message. Say a colleague will listen and reply.]");
    } else {
      notes.push(`[The customer sent a file${a.name ? `: ${a.name}` : ""}.]`);
    }
  }

  parts.unshift({ type: "text", text: notes.join("\n") || "What is this?" });
  return parts;
}

/** Short label for the inbox and for history, where a body is expected. */
export function describeAttachments(attachments: MediaAttachment[]): string {
  if (attachments.length === 0) return "";
  const counts = new Map<MediaKind, number>();
  for (const a of attachments) counts.set(a.type, (counts.get(a.type) ?? 0) + 1);
  const label: Record<MediaKind, string> = {
    image: "photo",
    video: "video",
    audio: "voice message",
    file: "file",
  };
  return [...counts.entries()]
    .map(([kind, n]) => `[${n > 1 ? `${n} ${label[kind]}s` : label[kind]}]`)
    .join(" ");
}
