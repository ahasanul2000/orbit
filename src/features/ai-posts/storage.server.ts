// Where AI Posts keeps its images: public/uploads/ai-posts/<workspace>/<file>,
// served by the existing /uploads/$ route. The database stores the relative
// path (/uploads/...) so the same row shows correctly on localhost and on the
// live domain; only Instagram, which fetches the image itself, needs the
// absolute URL (see publicImageUrl).

import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BUCKET = "ai-posts";
const UPLOAD_ROOT = path.resolve(process.cwd(), "public", "uploads");

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export const ACCEPTED_IMAGE_TYPES = Object.keys(EXTENSIONS);
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

export async function saveImage(
  workspaceId: string,
  bytes: Uint8Array,
  mime: string,
): Promise<string> {
  const ext = EXTENSIONS[mime];
  if (!ext) throw new Error("Only PNG, JPG or WebP images can be used.");
  const file = `${randomUUID()}.${ext}`;
  const dir = path.join(UPLOAD_ROOT, BUCKET, workspaceId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, file), bytes);
  return `/uploads/${BUCKET}/${workspaceId}/${file}`;
}

/** Accepts a data URL from the browser's file picker. */
export async function saveDataUrlImage(workspaceId: string, dataUrl: string): Promise<string> {
  const match = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(dataUrl);
  if (!match) throw new Error("That file isn't an image.");
  const mime = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new Error("Images must be 8 MB or smaller.");
  return saveImage(workspaceId, bytes, mime);
}

/** Reads back an image this feature stored, refusing anything else — the path
 *  comes from the database, but a row should never be able to reach outside
 *  the workspace's own folder. */
export async function readStoredImage(
  workspaceId: string,
  relativeUrl: string,
): Promise<{ bytes: Buffer; mime: string; fileName: string }> {
  const prefix = `/uploads/${BUCKET}/${workspaceId}/`;
  if (!relativeUrl.startsWith(prefix)) throw new Error("Image not found.");
  const fileName = relativeUrl.slice(prefix.length);
  if (!/^[A-Za-z0-9-]+\.(png|jpg|webp)$/.test(fileName)) throw new Error("Image not found.");
  const bytes = await readFile(path.join(UPLOAD_ROOT, BUCKET, workspaceId, fileName));
  const ext = fileName.split(".").pop()!;
  const mime = Object.entries(EXTENSIONS).find(([, e]) => e === ext)?.[0] ?? "image/png";
  return { bytes, mime, fileName };
}

/** The address Meta's servers can fetch the image from. */
export function publicImageUrl(relativeUrl: string): string {
  const base =
    process.env.PUBLIC_APP_URL ||
    process.env.APP_URL ||
    process.env.PUBLIC_WEBHOOK_BASE_URL ||
    process.env.ORBIT_API_URL ||
    "https://orbitchatbot.com";
  return `${base.replace(/\/$/, "")}${relativeUrl}`;
}
