import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BUCKET = "logos";
const UPLOAD_ROOT = path.resolve(process.cwd(), "public", "uploads");

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

export async function saveWorkspaceLogo(workspaceId: string, dataUrl: string): Promise<string> {
  const match = /^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i.exec(dataUrl);
  if (!match) throw new Error("File must be a valid image.");

  const rawMime = match[1].toLowerCase();
  const mime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const ext = EXTENSIONS[mime];
  if (!ext) throw new Error("Only PNG, JPG, WebP or SVG images are supported.");

  const bytes = Buffer.from(match[2], "base64");
  if (bytes.byteLength > 5 * 1024 * 1024) {
    throw new Error("Logo image must be 5 MB or smaller.");
  }

  const file = `logo-${Date.now()}-${randomUUID().slice(0, 8)}.${ext}`;
  const dir = path.join(UPLOAD_ROOT, BUCKET, workspaceId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, file), bytes);
  return `/uploads/${BUCKET}/${workspaceId}/${file}`;
}
