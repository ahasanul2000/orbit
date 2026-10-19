// [KNOWLEDGE-UPLOAD · Ahasanul] Reads a knowledge "website" link that is
// really a file: a Google Sheet (as CSV), a Google Doc (as text), a Google
// Drive file, or a direct link to an .xlsx/.csv/.pdf/.docx. Anything else is
// a web page, read the way it always was.
//
// Only links anyone can open work; a private one gets a clear message.

import { extractText, kindFor, MAX_FILE_BYTES } from "./extract.server";

type Plan = { url: string; name: string; private: string };

const PRIVATE_SHEET =
  'This Google Sheet isn\'t public. In Google Sheets: Share → General access → "Anyone with the link" → Viewer.';
const PRIVATE_FILE =
  'This Google file isn\'t public. In Google Drive: Share → General access → "Anyone with the link" → Viewer.';

/** Where to download a Google link from, or null for an ordinary link. */
export function googlePlan(raw: string): Plan | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const idFrom = (re: RegExp) => u.pathname.match(re)?.[1] ?? u.searchParams.get("id");

  if (u.hostname === "docs.google.com" && u.pathname.includes("/spreadsheets/")) {
    const id = idFrom(/\/spreadsheets\/d\/([\w-]+)/);
    if (!id) return null;
    const gid = u.searchParams.get("gid") ?? u.hash.match(/gid=(\d+)/)?.[1] ?? "0";
    return {
      // As Excel, not CSV: CSV drops merged cells' values below their first row.
      url: `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx&gid=${gid}`,
      name: "sheet.xlsx",
      private: PRIVATE_SHEET,
    };
  }
  if (u.hostname === "docs.google.com" && u.pathname.includes("/document/")) {
    const id = idFrom(/\/document\/d\/([\w-]+)/);
    if (!id) return null;
    return {
      url: `https://docs.google.com/document/d/${id}/export?format=txt`,
      name: "document.txt",
      private: PRIVATE_FILE,
    };
  }
  if (u.hostname === "drive.google.com") {
    const id = idFrom(/\/file\/d\/([\w-]+)/);
    if (!id) return null;
    return {
      url: `https://drive.google.com/uc?export=download&id=${id}`,
      name: "",
      private: PRIVATE_FILE,
    };
  }
  return null;
}

function nameFromDisposition(header: string | null): string {
  if (!header) return "";
  const star = header.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (star) return decodeURIComponent(star);
  return header.match(/filename="?([^";]+)"?/i)?.[1] ?? "";
}

/** The link's text for the knowledge base. `readPage` is the knowledge
 *  base's own web-page reader, used for ordinary links. */
export async function fetchKnowledgeUrl(
  url: string,
  readPage: (url: string) => Promise<string>,
): Promise<string> {
  const plan = googlePlan(url);
  const path = (() => {
    try {
      return new URL(url).pathname;
    } catch {
      return "";
    }
  })();
  const fileKind = kindFor(path);
  if (!plan && (!fileKind || fileKind === "text")) return readPage(url);

  const res = await fetch(plan?.url ?? url, {
    headers: { "User-Agent": "Orbit-KB/1.0" },
    redirect: "follow",
  });
  const type = res.headers.get("content-type") ?? "";
  // Google answers a private link with its sign-in page.
  if (plan && (res.status === 401 || res.status === 403 || type.includes("text/html"))) {
    throw new Error(plan.private);
  }
  if (!res.ok) throw new Error(`Fetch failed ${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_FILE_BYTES) {
    throw new Error("The file is larger than 10 MB.");
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const name =
    nameFromDisposition(res.headers.get("content-disposition")) ||
    plan?.name ||
    path.split("/").pop() ||
    "file";
  const { text } = await extractText(buf, name, type);
  return text;
}
