// [ACCOUNTING · Ahasanul] Handing files to the person in the browser: saving
// an Excel file, and opening an invoice in the print dialog (where "Save as
// PDF" keeps it). Shared by the platform and workspace Accounting pages.

import { XLSX_MIME } from "./xlsx";

export function downloadXlsx(bytes: Uint8Array<ArrayBuffer>, fileName: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: XLSX_MIME }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

/** Prints a whole HTML page through a hidden frame. Returns false when the
 *  browser wouldn't give us one. */
export function printHtml(html: string): boolean {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return false;
  }
  doc.open();
  doc.write(html);
  doc.close();
  // The print dialog names the PDF after the parent page's title.
  const title = document.title;
  document.title = doc.title;
  setTimeout(() => {
    win.focus();
    win.print();
    document.title = title;
    setTimeout(() => frame.remove(), 1000);
  }, 250);
  return true;
}
