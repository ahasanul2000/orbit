// [KNOWLEDGE-ORGANIZE · Ahasanul] Organizing uploaded text, and reading a file
// by its bytes. The AI is faked; no network.
import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

const reply = vi.hoisted(() => ({ text: "", ok: true }));
vi.mock("@/lib/ai-provider.server", () => ({
  aiChat: vi.fn(async () => {
    if (!reply.ok) return new Response("no credit", { status: 402 });
    const chunk = JSON.stringify({ choices: [{ delta: { content: reply.text } }] });
    return new Response(`data: ${chunk}\n\ndata: [DONE]\n\n`, {
      headers: { "content-type": "text/event-stream" },
    });
  }),
}));
vi.mock("@/lib/inventory-parser.server", () => ({
  parsePdfBuffer: vi.fn(async () => "pdf text"),
  parseDocxBuffer: vi.fn(async () => "word text"),
}));

import { extractText, sniffKind } from "../extract.server";
import { combine } from "../organize";
import { checkPiece, numbersIn, organizePiece, pieces, planPieces } from "../organize.server";

const ORIGINAL =
  "তেজগাঁও, মোহাম্মদপুর: 01335-205804, 01713-053029\nSupro credit price 13,30,000 Tk";
const call = { fileName: "contacts.docx", workspaceId: "w", userId: "u" };

describe("numbersIn", () => {
  it("reads phones and prices the same in any digits or spacing", () => {
    expect(numbersIn("০১৭০০-৭৬৭৯২৭ ও 11,70,000")).toEqual(numbersIn("01700767927 and 11,70,000"));
    expect(numbersIn("+880 1700-767927").has("01700767927")).toBe(true);
    expect(numbersIn("01335-205804, 01713-053029")).toContain("01713053029");
  });
});

describe("checkPiece", () => {
  it("keeps a rewrite that has every number and separates its notes", () => {
    const out = checkPiece(
      ORIGINAL,
      "এলাকা: তেজগাঁও — নম্বর: 01335-205804, 01713-053029\nএলাকা: মোহাম্মদপুর — নম্বর: 01335-205804, 01713-053029\nSupro: ১৩,৩০,০০০ টাকা\n---NOTES---\n- Supro price has no date",
    );
    expect(out).toMatchObject({ lost: 0, invented: false, notes: ["Supro price has no date"] });
    expect(out.text).toContain("মোহাম্মদপুর — নম্বর");
  });

  it("puts back the original lines of numbers the rewrite dropped", () => {
    const out = checkPiece(ORIGINAL, "এলাকা: তেজগাঁও — নম্বর: 01335-205804, 01713-053029");
    expect(out.lost).toBe(1);
    expect(out.text).toContain("Supro credit price 13,30,000 Tk");
  });

  it("keeps the original when the rewrite has a number the file doesn't", () => {
    const out = checkPiece(ORIGINAL, "তেজগাঁও: 01999-999999\nSupro 13,30,000");
    expect(out).toMatchObject({ text: ORIGINAL, invented: true });
  });
});

describe("pieces", () => {
  it("splits at blank lines and never loses text", () => {
    const text = Array.from({ length: 30 }, (_, i) => `row ${i} `.repeat(30)).join("\n\n");
    const out = pieces(text, 1000);
    expect(out.length).toBeGreaterThan(5);
    expect(out.every((p) => p.length <= 1000)).toBe(true);
    expect(out.join("\n\n")).toBe(text);
  });
});

describe("organizePiece", () => {
  const piece = { piece: ORIGINAL, part: "part 1 of 1", ...call };

  it("returns the checked rewrite and its notes", async () => {
    reply.ok = true;
    reply.text =
      "তেজগাঁও: 01335-205804, 01713-053029\nSupro: 13,30,000\n---NOTES---\nCheck the Supro date";
    const out = await organizePiece(piece);
    expect(out).toMatchObject({ lost: 0, invented: false, notes: ["Check the Supro date"] });
    expect(out?.text).toContain("Supro: 13,30,000");
  });

  it("is null when the AI can't answer, even asked twice", async () => {
    reply.ok = false;
    vi.useFakeTimers(); // skips the wait before asking again
    const pending = organizePiece(piece);
    await vi.runAllTimersAsync();
    expect(await pending).toBeNull();
    vi.useRealTimers();
  });
});

describe("planPieces", () => {
  it("doesn't organize a very long file", () => {
    expect(planPieces("x".repeat(100_001))).toMatchObject({ parts: [] });
    expect(planPieces(ORIGINAL)).toEqual({ parts: [ORIGINAL], warnings: [] });
  });
});

describe("combine", () => {
  const ok = { text: "A", notes: ["check A"], lost: 0, invented: false };

  it("joins the pieces and keeps a failed one as it was", () => {
    const out = combine("a\n\nb", ["a", "b"], [ok, null]);
    expect(out).toEqual({
      text: "A\n\nb",
      organized: true,
      warnings: ["1 part(s) of the file were saved as they are.", "check A"],
    });
  });

  it("keeps the text as it was when every piece failed", () => {
    expect(combine("a\n\nb", ["a", "b"], [null, null])).toMatchObject({
      text: "a\n\nb",
      organized: false,
    });
  });

  it("keeps the text as it was when organized it's too long for a source", () => {
    const long = { ...ok, text: "x".repeat(200_001) };
    expect(combine("a", ["a"], [long])).toMatchObject({ text: "a", organized: false });
  });
});

describe("files with the wrong name", () => {
  const book = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["Area", "Phone"],
        ["Nakla", "01700-767927"],
      ]),
      "S",
    );
    return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  };

  it("reads an Excel file called .docx as a spreadsheet", async () => {
    expect(sniffKind(book(), "MAHINDRA CONTACT.xlsx.docx")).toBe("spreadsheet");
    const { text, kind } = await extractText(book(), "MAHINDRA CONTACT.xlsx.docx");
    expect(kind).toBe("spreadsheet");
    expect(text).toBe("Area: Nakla | Phone: 01700-767927");
  });

  it("reads a PDF by its bytes and plain text under any name", async () => {
    expect(sniffKind(Buffer.from("%PDF-1.7 ..."), "a.docx")).toBe("pdf");
    const { kind } = await extractText(Buffer.from("Nakla 01700-767927"), "contacts.data");
    expect(kind).toBe("text");
  });

  it("still asks for .docx for an old Word file", async () => {
    const doc = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]);
    await expect(extractText(doc, "old.doc")).rejects.toThrow(/\.docx/);
  });
});

describe("pieces and headings", () => {
  it("moves a heading at the end of a piece on to the lines it heads", () => {
    const rows = (n: number) =>
      Array.from({ length: n }, (_, i) => `থানা ${i}: 01700-76792${i}`).join("\n");
    const out = pieces(`টাঙ্গাইল এরিয়া\n\n${rows(9)}\n\nচট্টগ্রাম এরিয়া\n\n${rows(9)}`, 260);
    expect(out[0].endsWith("চট্টগ্রাম এরিয়া")).toBe(false);
    expect(out[1].startsWith("চট্টগ্রাম এরিয়া")).toBe(true);
  });
});
