# Admin knowledge base

Super Admin → AI → Knowledge base (`/admin?section=knowledge`): every account
in a table (search, sort, pages of 10/25/50). Open shows that account's
knowledge base to see, add, edit or delete; "Back to all accounts" goes back. The open
account is in the URL (`&account=<workspace id>`), so a refresh or link keeps
it. The account isn't notified.

## How it works

- The table lists every workspace with its owner, how many sources it has and
  when they last changed (`listKnowledgeAccounts`, platform admins only).
- The account's own Knowledge page is shown as it is (`KnowledgePage` from
  `src/routes/_app.knowledge.tsx`), inside `WorkspaceOverride` from
  `src/lib/orbit-context.tsx`, so every part of it works on the picked
  workspace: list, add (text, website, FAQ, document, photos), edit, re-index,
  delete, semantic search.
- No new server rules: the Knowledge functions already let platform admins into
  any workspace (`requireAccess` in `src/features/users/access.server.ts`).
- AI used while there (photo descriptions, file tidy-up) is billed to that
  account's workspace; its Accounting shows the admin as the user.

## Files

| File                                 | What it does           |
| ------------------------------------ | ---------------------- |
| `admin-knowledge.functions.ts`       | The list of accounts   |
| `components/admin-knowledge-tab.tsx` | The table and the page |

Shared files, tagged `[ADMIN-KNOWLEDGE · Ahasanul]`: `src/lib/orbit-context.tsx`
(`WorkspaceOverride`), `src/routes/_app.knowledge.tsx` (exported, `className`),
`src/routes/_app.admin.tsx` (the menu entry, the `account` URL param) and
`src/components/orbit/admin-sidebar.tsx` (the menu entry), `src/lib/admin-sections.ts` (`knowledge`).

No migration.
