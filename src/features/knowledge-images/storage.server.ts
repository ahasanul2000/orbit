// [KNOWLEDGE-IMAGES · Ahasanul] Where knowledge base photos are kept:
// public/uploads/knowledge/<workspace>/<file>, served by the /uploads route
// like AI Posts' images. The database keeps the relative path.

import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { MAX_IMAGE_BYTES } from "./types";

const BUCKET = "knowledge";
const UPLOAD_ROOT = path.resolve(process.cwd(), "public", "uploads");

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** The image in a data URL from the browser, checked. */
export function decodeImage(dataUrl: string): { bytes: Buffer; mime: string } {
  const match = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(dataUrl);
  const mime = match?.[1].toLowerCase().replace("image/jpg", "image/jpeg");
  if (!match || !mime || !EXTENSIONS[mime]) throw new Error("Use a JPG, PNG or WebP photo.");
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("This photo is too large.");
  return { bytes, mime };
}

export async function saveKnowledgeImage(workspaceId: string, dataUrl: string): Promise<string> {
  const { bytes, mime } = decodeImage(dataUrl);
  const file = `${randomUUID()}.${EXTENSIONS[mime]}`;
  const dir = path.join(UPLOAD_ROOT, BUCKET, workspaceId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, file), bytes);
  return `/uploads/${BUCKET}/${workspaceId}/${file}`;
}

/** Removes a photo's file; anything outside the workspace's folder is left alone. */
export async function deleteKnowledgeImage(workspaceId: string, relativeUrl: string) {
  const prefix = `/uploads/${BUCKET}/${workspaceId}/`;
  const file = relativeUrl.startsWith(prefix) ? relativeUrl.slice(prefix.length) : "";
  if (!/^[A-Za-z0-9-]+\.(jpg|png|webp)$/.test(file)) return;
  await unlink(path.join(UPLOAD_ROOT, BUCKET, workspaceId, file)).catch(() => {});
}
