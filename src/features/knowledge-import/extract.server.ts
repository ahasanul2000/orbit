// [KNOWLEDGE-UPLOAD · Ahasanul] Turns a file into knowledge-base text:
// Excel (.xlsx/.xls), CSV, PDF, Word (.docx) and plain text. Uses the same
// readers as the inventory import (xlsx, pdf-parse, mammoth).
//
// Spreadsheets become one paragraph per row, "Header: value | Header: value",
// separated by blank lines. The knowledge base splits on blank lines, so each
// product row stays together and a question naming one product finds its row.

import * as XLSX from "xlsx";

import { parseDocxBuffer, parsePdfBuffer } from "@/lib/inventory-parser.server";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** Same cap as a knowledge source's content. */
export const MAX_TEXT_CHARS = 200_000;

export type FileKind = "spreadsheet" | "pdf" | "docx" | "text";

export function kindFor(name: string, mime?: string | null): FileKind | null {
  const n = name.toLowerCase();
  const m = (mime ?? "").toLowerCase();
  if (
    /\.(xlsx|xls|csv|tsv)$/.test(n) ||
    m.includes("spreadsheet") ||
    m.includes("ms-excel") ||
    m.includes("text/csv")
  ) {
    return "spreadsheet";
  }
  if (n.endsWith(".pdf") || m.includes("application/pdf")) return "pdf";
  if (n.endsWith(".docx") || m.includes("wordprocessingml")) return "docx";
  if (/\.(txt|md)$/.test(n) || m.startsWith("text/plain")) return "text";
  return null;
}

/** What the bytes say the file is, whatever its name says ("x.xlsx.docx",
 *  a CSV saved as .xlsx). Null when they don't tell. */
export function sniffKind(buf: Buffer, name: string): FileKind | null {
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "pdf";
  // Word and Excel files are zips; their folder names say which.
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    const names = buf.toString("latin1");
    if (names.includes("word/")) return "docx";
    if (names.includes("xl/")) return "spreadsheet";
    return null;
  }
  // An old Office file: .xls is read, an old .doc isn't.
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0xd0cf11e0) {
    return /\.doc$/i.test(name) ? null : "spreadsheet";
  }
  return null;
}

/** No zero bytes at the start: a text file, whatever it's called. */
const looksLikeText = (buf: Buffer) => buf.length > 0 && !buf.subarray(0, 4096).includes(0);

const clean = (v: unknown) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();

/** Rows to text: the first non-empty row is the header; every other row
 *  becomes "Header: value | …", one paragraph each. */
export function rowsToText(rows: unknown[][]): string {
  const cells = rows.map((r) => r.map(clean)).filter((r) => r.some(Boolean));
  if (cells.length === 0) return "";
  const [header, ...body] = cells;
  if (body.length === 0) return header.filter(Boolean).join(" | ");
  return body
    .map((r) =>
      r
        .map((v, i) => (v ? `${header[i] || `Column ${i + 1}`}: ${v}` : ""))
        .filter(Boolean)
        .join(" | "),
    )
    .filter(Boolean)
    .join("\n\n");
}

/** A small RFC 4180 parser: commas (or tabs) only, quoted fields, "" escapes.
 *  (The xlsx reader guesses the delimiter and split on ";" inside a column.) */
export function parseDelimited(text: string, sep: "," | "\t" = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Copies each merged cell's value into every cell it covers. Excel keeps it
 *  only in the top-left cell, so rows under a merged "Phone Number" lost it. */
export function fillMergedCells(sheet: XLSX.WorkSheet): void {
  for (const m of sheet["!merges"] ?? []) {
    const top = sheet[XLSX.utils.encode_cell(m.s)];
    if (!top) continue;
    for (let r = m.s.r; r <= m.e.r; r++) {
      for (let c = m.s.c; c <= m.e.c; c++) {
        if (r === m.s.r && c === m.s.c) continue;
        sheet[XLSX.utils.encode_cell({ r, c })] = { ...top };
      }
    }
  }
}

function spreadsheetText(buf: Buffer, name: string, mime: string | null, binary: boolean): string {
  if (!binary && /\.tsv$/i.test(name))
    return rowsToText(parseDelimited(buf.toString("utf8"), "\t"));
  if (!binary && (/\.csv$/i.test(name) || /text\/csv/i.test(mime ?? ""))) {
    return rowsToText(parseDelimited(buf.toString("utf8")));
  }
  const book = XLSX.read(buf, { type: "buffer" });
  const parts: string[] = [];
  for (const sheetName of book.SheetNames) {
    const sheet = book.Sheets[sheetName];
    if (!sheet) continue;
    fillMergedCells(sheet);
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "", raw: false });
    const text = rowsToText(rows);
    if (text) parts.push(book.SheetNames.length > 1 ? `Sheet: ${sheetName}\n\n${text}` : text);
  }
  return parts.join("\n\n");
}

export async function extractText(
  buf: Buffer,
  name: string,
  mime?: string | null,
): Promise<{ text: string; kind: FileKind; truncated: boolean }> {
  if (buf.length > MAX_FILE_BYTES) throw new Error("File is larger than 10 MB.");
  const sniffed = sniffKind(buf, name);
  const kind =
    sniffed ?? kindFor(name, mime) ?? (/\.doc$/i.test(name) || !looksLikeText(buf) ? null : "text");
  if (!kind) {
    throw new Error(
      "Use an Excel (.xlsx/.xls), CSV, PDF, Word (.docx) or text file. For an old .doc, save it as .docx first.",
    );
  }
  let text = "";
  if (kind === "spreadsheet") text = spreadsheetText(buf, name, mime ?? null, sniffed !== null);
  else if (kind === "pdf")
    text = (await parsePdfBuffer(buf)).replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n");
  else if (kind === "docx") text = (await parseDocxBuffer(buf)).replace(/\n{3,}/g, "\n\n");
  else text = buf.toString("utf8");
  text = text.trim();
  if (!text) throw new Error("No text found in this file (a scanned PDF has none to read).");
  const truncated = text.length > MAX_TEXT_CHARS;
  return { text: truncated ? text.slice(0, MAX_TEXT_CHARS) : text, kind, truncated };
}
