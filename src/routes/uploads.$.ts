// Serves media that arrived after the build — customer photos, video and
// voice notes written by the storage client into public/uploads at runtime.
//
// Nitro only serves what was in public/ when the bundle was built, so a file
// saved minutes ago is a 404 to it and the inbox shows a broken image. This
// route reads from the live directory instead. Writing there (rather than into
// .output) is also what keeps the files across deploys: the release script
// copies over the app directory without deleting, so uploads survive.
//
// The path is a splat because stored media sits under a workspace folder —
// uploads/<bucket>/<workspace id>/<file> — so the depth is not fixed.

import { createFileRoute } from "@tanstack/react-router";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

const UPLOAD_ROOT = path.resolve(process.cwd(), "public", "uploads");

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  "3gp": "video/3gpp",
  webm: "video/webm",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  aac: "audio/aac",
  amr: "audio/amr",
  m4a: "audio/mp4",
  pdf: "application/pdf",
};

function contentTypeFor(file: string): string {
  const ext = file.split(".").pop()?.toLowerCase() ?? "";
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

/** Every segment we generate is a bucket, a workspace id, or a file name we
 *  built ourselves, so anything else is someone probing for other files. */
function isSafeSegment(segment: string): boolean {
  return (
    segment.length > 0 &&
    segment.length <= 255 &&
    !segment.includes("\\") &&
    !segment.includes("\0") &&
    segment !== "." &&
    segment !== ".."
  );
}

export const Route = createFileRoute("/uploads/$")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const splat = (params as { _splat?: string })._splat ?? "";
        const segments = splat.split("/").filter(Boolean);
        if (segments.length === 0 || !segments.every(isSafeSegment)) {
          return new Response("Not found", { status: 404 });
        }

        const fullPath = path.join(UPLOAD_ROOT, ...segments);
        // Belt and braces: even with the checks above, never serve outside the
        // upload root.
        if (!fullPath.startsWith(UPLOAD_ROOT + path.sep)) {
          return new Response("Not found", { status: 404 });
        }

        try {
          const info = await stat(fullPath);
          if (!info.isFile()) return new Response("Not found", { status: 404 });

          const stream = Readable.toWeb(createReadStream(fullPath)) as ReadableStream;
          return new Response(stream, {
            headers: {
              "content-type": contentTypeFor(segments[segments.length - 1]),
              "content-length": String(info.size),
              // File names carry the provider's message id, so a stored file
              // never changes once written.
              "cache-control": "public, max-age=31536000, immutable",
            },
          });
        } catch {
          return new Response("Not found", { status: 404 });
        }
      },
    },
  },
});
