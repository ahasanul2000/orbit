// [KNOWLEDGE-UPLOAD · Ahasanul] Files and links to knowledge text. No network.
import { afterEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

vi.mock("@/lib/inventory-parser.server", () => ({
  parsePdfBuffer: vi.fn(async () => "Page one\n\n\n\nPage two"),
  parseDocxBuffer: vi.fn(async () => "Word text"),
}));

import { extractText, kindFor, parseDelimited, rowsToText } from "../extract.server";
import { fetchKnowledgeUrl, googlePlan } from "../url.server";

describe("rowsToText", () => {
  it("writes each row as Header: value, one paragraph per row", () => {
    const text = rowsToText([
      ["Code", "Name", "Price"],
      ["J284", "Kitchen Scale", "865"],
      ["", "", ""],
      ["J285", "Grove Scale", ""],
    ]);
    expect(text).toBe(
      "Code: J284 | Name: Kitchen Scale | Price: 865\n\nCode: J285 | Name: Grove Scale",
    );
  });
});

describe("parseDelimited", () => {
  it("splits on commas only, keeping semicolons and quoted commas", () => {
    const rows = parseDelimited('Code,Spec,Price\nJ284,Capacity: 5 KG; Body: ABS,"4,485"\r\n');
    expect(rows).toEqual([
      ["Code", "Spec", "Price"],
      ["J284", "Capacity: 5 KG; Body: ABS", "4,485"],
    ]);
  });
});

describe("kindFor", () => {
  it("knows the file types", () => {
    expect(kindFor("a.xlsx")).toBe("spreadsheet");
    expect(kindFor("a.XLS")).toBe("spreadsheet");
    expect(kindFor("a.csv")).toBe("spreadsheet");
    expect(kindFor("a.pdf")).toBe("pdf");
    expect(kindFor("a.docx")).toBe("docx");
    expect(kindFor("file", "application/pdf")).toBe("pdf");
    expect(kindFor("a.doc")).toBeNull();
  });
});

describe("extractText", () => {
  it("reads an Excel file with Bangla", async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ["নাম", "দাম"],
        ["ম্যাক্সিমো", "১১,৭০,০০০"],
      ]),
      "S",
    );
    const buf = Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
    expect((await extractText(buf, "p.xlsx")).text).toBe("নাম: ম্যাক্সিমো | দাম: ১১,৭০,০০০");
  });

  it("reads a Bangla CSV as UTF-8", async () => {
    const r = await extractText(Buffer.from('নাম,দাম\nম্যাক্সিমো,"11,70,000"\n'), "p.csv");
    expect(r.text).toBe("নাম: ম্যাক্সিমো | দাম: 11,70,000");
  });

  it("tidies PDF text and refuses unknown or empty files", async () => {
    expect((await extractText(Buffer.from("%PDF"), "x.pdf")).text).toBe("Page one\n\nPage two");
    await expect(extractText(Buffer.from("x"), "x.doc")).rejects.toThrow(/\.docx/);
    await expect(extractText(Buffer.from("   "), "x.txt")).rejects.toThrow(/No text/);
  });

  it("keeps at most 200 KB of text", async () => {
    const r = await extractText(Buffer.from("a".repeat(250_000)), "x.txt");
    expect(r.truncated).toBe(true);
    expect(r.text).toHaveLength(200_000);
  });
});

describe("googlePlan", () => {
  it("turns a sheet link into its CSV export, keeping the tab", () => {
    expect(
      googlePlan("https://docs.google.com/spreadsheets/d/AbC-1_x/edit?gid=42#gid=42")?.url,
    ).toBe("https://docs.google.com/spreadsheets/d/AbC-1_x/export?format=csv&gid=42");
    expect(googlePlan("https://docs.google.com/spreadsheets/d/AbC/edit#gid=7")?.url).toContain(
      "gid=7",
    );
  });

  it("turns Docs and Drive links into downloads, and leaves other links alone", () => {
    expect(googlePlan("https://docs.google.com/document/d/D0c/edit")?.url).toBe(
      "https://docs.google.com/document/d/D0c/export?format=txt",
    );
    expect(googlePlan("https://drive.google.com/file/d/F1le/view?usp=sharing")?.url).toBe(
      "https://drive.google.com/uc?export=download&id=F1le",
    );
    expect(googlePlan("https://example.com/prices")).toBeNull();
  });
});

describe("fetchKnowledgeUrl", () => {
  afterEach(() => vi.unstubAllGlobals());
  const readPage = vi.fn(async () => "PAGE TEXT");

  it("reads an ordinary page the old way", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect(await fetchKnowledgeUrl("https://example.com/about", readPage)).toBe("PAGE TEXT");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads a public sheet as rows", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("Code,Price\nJ284,865\n", { headers: { "content-type": "text/csv" } }),
      ),
    );
    expect(await fetchKnowledgeUrl("https://docs.google.com/spreadsheets/d/X/edit", readPage)).toBe(
      "Code: J284 | Price: 865",
    );
  });

  it("explains how to share a private sheet", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response("<html>Sign in</html>", { headers: { "content-type": "text/html" } }),
      ),
    );
    await expect(
      fetchKnowledgeUrl("https://docs.google.com/spreadsheets/d/X/edit", readPage),
    ).rejects.toThrow(/Anyone with the link/);
  });
});

describe("linkSourceToAgents", () => {
  it("links to the workspace's active agents and never throws", async () => {
    vi.resetModules();
    const sql = vi.fn(async (_q: string, _p?: unknown[]) => ({ rowCount: 2, rows: [] }));
    vi.doMock("@/lib/db.server", () => ({ sql }));
    const { linkSourceToAgents } = await import("../link.server");
    expect(await linkSourceToAgents("ws", "src")).toBe(2);
    expect(String(sql.mock.calls[0][0])).toContain("a.is_active");
    expect(String(sql.mock.calls[0][0])).toContain("on conflict do nothing");
    sql.mockRejectedValueOnce(new Error("db down"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await linkSourceToAgents("ws", "src")).toBe(0);
  });
});
