# Knowledge base table [KNOWLEDGE-TABLE · Ahasanul]

The sources on the Knowledge Base page, as a table with search, pages, and
edit, re-index and delete on each row.

- **Search** looks in the name, link and text of the sources already loaded.
- **Edit:** text, FAQ, document and photo sources change their title and text
  (a photo's text is its description; its file can't change). A link changes
  its title and URL only, because its text is read from the link every day.
  New text or a new URL is indexed again; a new title isn't.
- **Adding:** a card opens only that type's form. "Add source" still asks for
  the type.

## Files outside this folder (tagged `[KNOWLEDGE-TABLE · Ahasanul]`)

- `src/routes/_app.knowledge.tsx`: uses the table; the add dialog's title and
  type row.
- `src/lib/knowledge.functions.ts`: `updateSourceContent` takes a link's `url`.
- `src/hooks/use-knowledge.ts`: `useUpdateSource` takes `url`.
