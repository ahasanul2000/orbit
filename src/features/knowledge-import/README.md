# Knowledge upload and links [KNOWLEDGE-UPLOAD · Ahasanul]

The knowledge base takes files and Google links as well as pasted text.

## Upload a file

Knowledge Base → **Document** (or Text/FAQ) → drop a file on the upload area, or click it to choose one. The file's text
fills the Content box. Check it, then press **Add & index**, as with pasted text.

| File                          | How it's read                                                                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Excel (.xlsx, .xls), CSV, TSV | One paragraph per row: `Header: value \| Header: value`. A product row stays together, so a question naming the product or its code finds that row |
| PDF                           | Its text (a scanned PDF has none)                                                                                                                  |
| Word (.docx)                  | Its text. An old .doc must be saved as .docx first                                                                                                 |
| .txt, .md                     | As is                                                                                                                                              |

- Files can be up to 10 MB; the text kept is up to ~200 KB, the knowledge base's limit.
- The readers are the inventory import's (`src/lib/inventory-parser.server.ts`),
  so no extra libraries are needed.
- Merged cells (one phone number across many upazila rows) are copied into every row they cover, so each row is complete.
- CSV uses its own comma-only parser. The xlsx library guesses the delimiter
  and split on `;` inside a column.

## Links (Add website)

Besides web pages, a link can be:

- a **Google Sheet**, read as an Excel file (all its tabs), so merged cells keep their values;
- a **Google Doc**, read as text;
- a **Google Drive file** (PDF, Excel, Word);
- a direct link to an .xlsx/.csv/.pdf/.docx file.

The link must be shared as "Anyone with the link can view". A private one
shows how to share it.

## On for agents straight away

A new source is switched on for every **active** agent in the workspace
(`link.server.ts`, called from `createSource`). It can be switched off per agent
under the agent's Knowledge sources → Manage. Sources added before, links
switched off, and agents created later are never changed.

## Keeping links fresh

- **Re-index** on a source reads the link again.
- **Every day:** `POST /api/public/cron/knowledge-refresh` refreshes linked
  sources not read for 20 hours (50 per call), so extra calls cost nothing.
  Crontab on the server:

  ```
  0 4 * * * curl -s -X POST https://orbitchatbot.com/api/public/cron/knowledge-refresh
  ```

## Files outside this folder (tagged `[KNOWLEDGE-UPLOAD · Ahasanul]`)

- `src/routes/_app.knowledge.tsx`:
  - the upload area (drag & drop or click) and hints;
  - the cards' wording;
  - the dialog now opens on the card that was clicked.
- `src/lib/knowledge.functions.ts`: links are read through `fetchKnowledgeUrl` (loaded lazily, since this file also loads in the browser); `reindexSourceById` is exported; `createSource` links a new source to the agents.
- `src/hooks/use-knowledge.ts`: after adding a source, the agents' source ticks refresh.
- `src/lib/inventory-parser.server.ts`: `parsePdfBuffer` uses pdf-parse 2.x's `PDFParse` class. The old call threw "pdfParse is not a function", which also broke PDF upload in Inventory.
- `src/routes/api/public/cron/knowledge-refresh.ts`: the daily route.
