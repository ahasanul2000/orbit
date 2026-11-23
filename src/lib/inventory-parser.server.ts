import * as XLSX from "xlsx";
import type { ParsedCatalogItem } from "./inventory.types";
import { parseCsv } from "./csv";
import { aiChat } from "./ai-provider.server";

/**
 * Extracts key-value pairs from semi-colon or newline separated specification strings
 * e.g. "Capacity: 0-5 KG; Body: ABS; Key Pad: Plastic" -> { "Capacity": "0-5 KG", "Body": "ABS", "Key Pad": "Plastic" }
 */
export function parseSpecsToAttributes(specStr: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  if (!specStr) return attrs;

  const parts = specStr.split(/[;\n]/).map((p) => p.trim()).filter(Boolean);
  for (const part of parts) {
    const colonIdx = part.indexOf(":");
    if (colonIdx > 0) {
      const k = part.slice(0, colonIdx).trim();
      const v = part.slice(colonIdx + 1).trim();
      if (k && v) {
        attrs[k] = v;
      }
    }
  }
  return attrs;
}

/**
 * Normalizes numeric price string from formats like "4,485", "865", "৳ 2,610", "BDT 1500"
 */
export function normalizePrice(raw: unknown): number {
  if (typeof raw === "number") return isNaN(raw) ? 0 : raw;
  if (!raw) return 0;
  const str = String(raw).replace(/[^0-9.]/g, "");
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

/**
 * Normalizes numeric stock quantity from formats like "15", "0", "25 pcs"
 * Defaults to 0 if missing, empty, or unparseable.
 */
export function normalizeStock(raw: unknown): number {
  if (typeof raw === "number") return isNaN(raw) ? 0 : Math.max(0, Math.floor(raw));
  if (!raw) return 0;
  const str = String(raw).replace(/[^0-9]/g, "");
  const num = parseInt(str, 10);
  return isNaN(num) ? 0 : Math.max(0, num);
}

/**
 * Maps 2D string grid (from CSV or XLSX) to normalized ParsedCatalogItem array
 */
export function mapGridToCatalogItems(grid: string[][]): ParsedCatalogItem[] {
  if (!grid || grid.length < 2) return [];

  const norm = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9\u0980-\u09FF]/g, "");

  // Find header row (check first 10 rows)
  let headerIdx = -1;
  let skuCol = -1;
  let nameCol = -1;
  let priceCol = -1;
  let stockCol = -1;
  let specCol = -1;
  let warrantyCol = -1;
  let mediaCol = -1;

  for (let r = 0; r < Math.min(10, grid.length); r++) {
    const row = grid[r] || [];
    for (let c = 0; c < row.length; c++) {
      const cell = norm(String(row[c] || ""));
      if (!cell) continue;

      if (
        cell.includes("productcode") ||
        cell === "code" ||
        cell === "sku" ||
        cell === "model" ||
        cell.includes("itemcode") ||
        cell.includes("কোড")
      ) {
        if (skuCol === -1) skuCol = c;
      }
      if (
        cell.includes("productname") ||
        cell === "name" ||
        cell === "product" ||
        cell === "item" ||
        cell.includes("itemname") ||
        cell.includes("নাম")
      ) {
        if (nameCol === -1) nameCol = c;
      }
      if (
        cell.includes("price") ||
        cell.includes("mrp") ||
        cell.includes("taka") ||
        cell.includes("rate") ||
        cell.includes("টাকা") ||
        cell.includes("মূল্য")
      ) {
        if (priceCol === -1) priceCol = c;
      }
      if (
        cell.includes("stock") ||
        cell.includes("quantity") ||
        cell === "qty" ||
        cell === "count" ||
        cell.includes("মজুদ") ||
        cell.includes("পরিমাণ")
      ) {
        if (stockCol === -1) stockCol = c;
      }
      if (
        cell.includes("specification") ||
        cell.includes("spec") ||
        cell.includes("allproductinfo") ||
        cell.includes("details") ||
        cell.includes("info") ||
        cell.includes("বিবরণ")
      ) {
        if (specCol === -1) specCol = c;
      }
      if (
        cell.includes("warranty") ||
        cell.includes("guarantee") ||
        cell.includes("ওয়ারেন্টি") ||
        cell.includes("গ্যারান্টি")
      ) {
        if (warrantyCol === -1) warrantyCol = c;
      }
      if (
        cell.includes("image") ||
        cell.includes("photo") ||
        cell.includes("picture") ||
        cell.includes("media") ||
        cell.includes("thumbnail") ||
        cell.includes("ছবি")
      ) {
        if (mediaCol === -1) mediaCol = c;
      }
    }

    // If we found at least name and price or name and code, this is the header row
    if (nameCol !== -1 || (skuCol !== -1 && priceCol !== -1)) {
      headerIdx = r;
      break;
    }
  }

  // Fallback defaults if no header detected
  if (headerIdx === -1) {
    headerIdx = 0;
    skuCol = 0;
    nameCol = 1;
    priceCol = 2;
    specCol = 3;
    warrantyCol = 4;
  }

  const items: ParsedCatalogItem[] = [];

  for (let r = headerIdx + 1; r < grid.length; r++) {
    const row = grid[r] || [];
    if (!row || row.length === 0) continue;

    const rawName = nameCol >= 0 ? String(row[nameCol] || "").trim() : "";
    const rawSku = skuCol >= 0 ? String(row[skuCol] || "").trim() : "";
    const rawPrice = priceCol >= 0 ? row[priceCol] : 0;
    const rawStock = stockCol >= 0 ? row[stockCol] : 0;
    const rawSpec = specCol >= 0 ? String(row[specCol] || "").trim() : "";
    const rawWarranty = warrantyCol >= 0 ? String(row[warrantyCol] || "").trim() : "";
    const rawMedia = mediaCol >= 0 ? String(row[mediaCol] || "").trim() : "";

    // Skip empty lines
    if (!rawName && !rawSku) continue;

    const price = normalizePrice(rawPrice);
    const stock_quantity = normalizeStock(rawStock);
    const attributes = parseSpecsToAttributes(rawSpec);
    if (rawWarranty) {
      attributes["Warranty"] = rawWarranty;
    }

    const mediaUrls = rawMedia
      ? rawMedia
          .split(/[,;\s]+/)
          .map((u) => u.trim())
          .filter((u) => /^https?:\/\//i.test(u) || u.startsWith("/"))
      : [];

    items.push({
      sku: rawSku,
      name: rawName || rawSku,
      price,
      stock_quantity,
      specification: rawSpec,
      warranty: rawWarranty,
      attributes,
      media: mediaUrls,
    });
  }

  return items;
}

/**
 * Parses spreadsheet files (XLSX, XLS, CSV) into normalized catalog items
 */
export function parseSpreadsheetBuffer(buffer: Buffer, fileName: string): ParsedCatalogItem[] {
  const ext = (fileName.split(".").pop() || "").toLowerCase();

  // If CSV or TSV, parse directly with parseCsv for accurate RFC-4180 handling
  if (ext === "csv" || ext === "tsv") {
    const text = buffer.toString("utf8");
    const grid = parseCsv(text);
    return mapGridToCatalogItems(grid);
  }

  // If XLSX / XLS, use sheetjs to convert each sheet to 2D array
  const workbook = XLSX.read(buffer, { type: "buffer" });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    return [];
  }

  const allItems: ParsedCatalogItem[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const grid = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: "" });
    const items = mapGridToCatalogItems(grid);
    allItems.push(...items);
  }

  // Fallback if headers were not recognized: extract via AI from sheet text
  if (allItems.length === 0) {
    let sheetText = "";
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const csv = XLSX.utils.sheet_to_csv(sheet);
      sheetText += `\n--- Sheet: ${sheetName} ---\n${csv}\n`;
    }
    if (sheetText.trim()) {
      return extractProductsFromTextViaAiSyncFallback(sheetText);
    }
  }

  return allItems;
}

function extractProductsFromTextViaSync(text: string): ParsedCatalogItem[] {
  const grid = parseCsv(text);
  const parsed = mapGridToCatalogItems(grid);
  if (parsed.length > 0) return parsed;
  return parseTextRegexFallback(text);
}

function extractProductsFromTextViaAiSyncFallback(text: string): ParsedCatalogItem[] {
  return extractProductsFromTextViaSync(text);
}

async function extractProductsFromSingleChunk(
  chunk: string,
  workspaceId?: string,
): Promise<ParsedCatalogItem[]> {
  const systemPrompt = `You are a strict data extraction assistant.
Extract all product items from the provided catalog text into a JSON array of objects.
Each object in the array MUST have the following structure:
{
  "sku": string,           // Product Code (e.g. "J284" or model number or empty string if not found)
  "name": string,          // Product Name (e.g. "ACI Kitchen Scale Flat (0-5 KG)")
  "price": number,         // Price in TAKA / MRP as a number (e.g. 865)
  "stock": number,         // Stock quantity as integer (e.g. 25, default 0 if not specified)
  "specification": string, // All Product Info / specs (e.g. "Capacity: 0-5 KG; Body: ABS; Tray: Flat")
  "warranty": string,      // Warranty info (e.g. "2 Years", "6 Months", "No Warranty")
  "media": string[]        // Product image / photo URLs (e.g. ["https://..."]) if mentioned, else []
}

Guidelines:
- Return ONLY the raw valid JSON array starting with [ and ending with ].
- Do NOT wrap in markdown backticks or commentary.
- If a product doesn't have an explicit warranty, put "No Warranty" or "".
- If stock is not specified or unavailable, put 0.
- If image URLs are mentioned, extract them into the "media" array.
- If no valid products are found in the text, return [].`;

  try {
    const res = await aiChat(
      {
        model: "brand/gemini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Here is the document text to extract products from:\n\n${chunk}` },
        ],
        temperature: 0.1,
      },
      { workspaceId, feature: "catalog_import" },
    );

    if (res.ok) {
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = json.choices?.[0]?.message?.content?.trim() || "";
      const cleanJson = content.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
      const parsed = JSON.parse(cleanJson);

      if (Array.isArray(parsed)) {
        return parsed
          .map((item: any) => ({
            sku: String(item.sku || "").trim(),
            name: String(item.name || "").trim(),
            price: normalizePrice(item.price),
            stock_quantity: normalizeStock(item.stock ?? item.stock_quantity ?? 0),
            specification: String(item.specification || "").trim(),
            warranty: String(item.warranty || "").trim(),
            attributes: parseSpecsToAttributes(String(item.specification || "")),
            media: Array.isArray(item.media)
              ? item.media
                  .map((m: any) => String(m || "").trim())
                  .filter((u: string) => /^https?:\/\//i.test(u) || u.startsWith("/"))
              : typeof item.image === "string" && /^https?:\/\//i.test(item.image.trim())
                ? [item.image.trim()]
                : [],
          }))
          .filter((i) => Boolean(i.name));
      }
    }
  } catch (err) {
    console.warn("[inventory-parser] AI extraction error on chunk, falling back to line parsing:", err);
  }

  return parseTextRegexFallback(chunk);
}

/**
 * Uses AI to structure raw unstructured document text into product catalog items.
 * Handles large text files of ANY size by intelligent chunking and parallel processing.
 */
export async function extractProductsFromTextViaAi(
  text: string,
  workspaceId?: string,
): Promise<ParsedCatalogItem[]> {
  const clean = text.trim();
  if (!clean) return [];

  // Check if text already looks like a table or CSV
  if (clean.includes(",") && clean.includes("\n")) {
    const grid = parseCsv(clean);
    const parsed = mapGridToCatalogItems(grid);
    if (parsed.length > 0) {
      return parsed;
    }
  }

  // Chunk text into segments of ~12,000 characters to prevent token limits and context loss
  const CHUNK_SIZE = 12000;
  const CHUNK_OVERLAP = 400;
  const chunks: string[] = [];

  if (clean.length <= CHUNK_SIZE) {
    chunks.push(clean);
  } else {
    let start = 0;
    while (start < clean.length) {
      let end = Math.min(start + CHUNK_SIZE, clean.length);
      if (end < clean.length) {
        const nextBreak = clean.lastIndexOf("\n", end);
        if (nextBreak > start + CHUNK_SIZE / 2) {
          end = nextBreak + 1;
        }
      }
      const slice = clean.slice(start, end).trim();
      if (slice) chunks.push(slice);
      if (end >= clean.length) break;
      start = Math.max(start + 1, end - CHUNK_OVERLAP);
    }
  }

  const allItems: ParsedCatalogItem[] = [];
  const seenKeys = new Set<string>();

  // Process chunks in parallel batches of 3
  const BATCH_SIZE = 3;
  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map((chunk) => extractProductsFromSingleChunk(chunk, workspaceId)),
    );
    for (const items of results) {
      for (const item of items) {
        const key = `${(item.sku || "").toLowerCase()}:::${item.name.toLowerCase()}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          allItems.push(item);
        }
      }
    }
  }

  return allItems;
}

/**
 * Fallback line parser for plain text
 */
export function parseTextRegexFallback(text: string): ParsedCatalogItem[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const items: ParsedCatalogItem[] = [];

  for (const line of lines) {
    const parts = line.includes("\t") ? line.split("\t") : line.split(",");
    if (parts.length >= 2) {
      const p0 = parts[0].trim();
      const p1 = parts[1].trim();
      if (/product|code|name|price|mrp/i.test(p0) && /name|price/i.test(p1)) {
        continue;
      }
      const priceVal = normalizePrice(parts.find((p) => /[0-9]{2,}/.test(p)) || 0);
      const sku = p0.length <= 15 ? p0 : "";
      const name = p0.length > 15 ? p0 : p1;
      const spec = parts.slice(2).join("; ").trim();
      const media = parts
        .map((p) => p.trim())
        .filter((p) => /^https?:\/\/\S+/i.test(p) && (p.includes("jpg") || p.includes("png") || p.includes("webp") || p.includes("image") || p.includes("photo")));

      if (name) {
        items.push({
          sku,
          name,
          price: priceVal,
          stock_quantity: 0,
          specification: spec,
          warranty: "",
          attributes: parseSpecsToAttributes(spec),
          media,
        });
      }
    }
  }

  return items;
}

/**
 * Parses PDF buffer using pdf-parse and extracts text
 */
export async function parsePdfBuffer(buffer: Buffer): Promise<string> {
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.text || "";
  } finally {
    await parser.destroy();
  }
}

/**
 * Parses DOCX buffer using mammoth and extracts text
 */
export async function parseDocxBuffer(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return result.value || "";
}

/**
 * Extracts printable text strings from binary DOC or unknown files as fallback
 */
export function extractTextFromBinary(buffer: Buffer): string {
  const str = buffer.toString("utf8");
  return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, " ").trim();
}

/**
 * Universal catalog file parser: handles XLSX, XLS, CSV, PDF, DOCX, DOC, TXT
 */
export async function parseCatalogFile(
  buffer: Buffer,
  fileName: string,
  workspaceId?: string,
): Promise<ParsedCatalogItem[]> {
  const ext = (fileName.split(".").pop() || "").toLowerCase();

  if (["xlsx", "xls", "csv", "tsv"].includes(ext)) {
    const items = parseSpreadsheetBuffer(buffer, fileName);
    if (items.length > 0) return items;
    // If standard column matching found 0 items, run full sheet text through AI extraction
    try {
      const workbook = XLSX.read(buffer, { type: "buffer" });
      let sheetText = "";
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) continue;
        const csv = XLSX.utils.sheet_to_csv(sheet);
        sheetText += `\n--- Sheet: ${sheetName} ---\n${csv}\n`;
      }
      if (sheetText.trim()) {
        return await extractProductsFromTextViaAi(sheetText, workspaceId);
      }
    } catch (err) {
      console.warn("[inventory-parser] Sheet AI fallback error:", err);
    }
    return items;
  }

  if (ext === "pdf") {
    const text = await parsePdfBuffer(buffer);
    return extractProductsFromTextViaAi(text, workspaceId);
  }

  if (ext === "docx") {
    const text = await parseDocxBuffer(buffer);
    return extractProductsFromTextViaAi(text, workspaceId);
  }

  if (ext === "doc") {
    const text = extractTextFromBinary(buffer);
    return extractProductsFromTextViaAi(text, workspaceId);
  }

  const text = buffer.toString("utf8");
  return extractProductsFromTextViaAi(text, workspaceId);
}
