// [ACCOUNTING · Ahasanul] The Excel writer: a valid zip with the right parts.
import { describe, expect, it } from "vitest";

import { buildXlsx, columnName, crc32 } from "../xlsx";

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe("xlsx", () => {
  it("names columns like a spreadsheet", () => {
    expect([0, 1, 25, 26, 27, 701, 702].map(columnName)).toEqual([
      "A",
      "B",
      "Z",
      "AA",
      "AB",
      "ZZ",
      "AAA",
    ]);
  });

  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789")).toString(16)).toBe("cbf43926");
  });

  it("writes a zip holding the workbook, with text, numbers and escaping", () => {
    const bytes = buildXlsx(
      [
        ["User", "Cost (BDT)"],
        ["Rahim <Sales> & Co", 17.66],
        ["Total", 18],
      ],
      { sheetName: "AI cost", widths: [20, 12], boldRows: [0, 2] },
    );
    // Zip local file header, then the end-of-central-directory record.
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect([...bytes.slice(-22, -18)]).toEqual([0x50, 0x4b, 0x05, 0x06]);
    const body = text(bytes);
    for (const part of [
      "[Content_Types].xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
      "xl/styles.xml",
    ]) {
      expect(body).toContain(part);
    }
    expect(body).toContain("Rahim &lt;Sales&gt; &amp; Co");
    expect(body).toContain('<c r="B2" s="2"><v>17.66</v></c>');
    expect(body).toContain('<c r="B3" s="1"><v>18</v></c>');
    expect(body).toContain('name="AI cost"');
  });
});
