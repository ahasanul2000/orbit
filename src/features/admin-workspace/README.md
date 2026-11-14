# Admin inside a customer's workspace

Super Admin → AI → **Workspace access** (`/admin?section=workspace-access`):
every workspace in a table, with a column per media — Facebook, Instagram,
WhatsApp, TikTok, Web chat — showing how many are connected in its brand
colour (a red dot when one is disconnected or has an error). Clicking a count
opens a card listing each one: name, status, since when, and what's wrong;
Facebook's card also shows the Facebook accounts that connected the Pages.
Above the table: totals per media; search (workspace, owner, email or a
channel's name), a "With …" media filter, sorting, pages of 10/25/50.

**Enter workspace** on a row runs the whole app (sidebar, every page) on that
customer's workspace, and the Super Admin works it as its owner: see, add,
edit, delete, reply. The customer isn't told, and the admin is **not** added
as a member (no Team list entry).

Built by Ahasanul. Every change outside this folder is marked
`[ADMIN-WORKSPACE · Ahasanul]`:

```bash
grep -rn "ADMIN-WORKSPACE · Ahasanul" src
```

## Never mistaken for their own account

- A red strip under the top bar on every page: "You are inside **X**'s
  workspace (owner: name · email) — changes are live", with **Exit**.
- An **Admin view** badge beside the workspace name in the top bar.
- `[X]` in front of the browser tab's title.

**Exit** goes back to Workspace access. Being inside is kept for that browser tab
only (`sessionStorage`): a refresh stays inside; a new tab, Exit or signing
out leaves. The Super Admin panel (`/admin`) always stays the admin's own.

AI used while inside is billed to the customer's workspace, like any of its
own use (in its Accounting the rows show the admin as the user).

## How it works

| Piece                                 | What it does                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------- |
| `admin-view.ts`                       | Which workspace the admin is inside (this tab only)                                    |
| `admin-workspace.functions.ts`        | Every workspace with its channels; the one entered and its owner; platform admins only |
| `media.ts`                            | The media columns: providers and brand colours                                         |
| `components/workspace-access-tab.tsx` | The table, the media cards, Enter workspace                                            |
| `components/admin-workspace-view.tsx` | Wraps the app with the workspace (as owner), the strip, badge, title                   |

`WorkspaceOverride` in `src/lib/orbit-context.tsx` gives every page
that workspace with owner rights. On the server, each check that asked "is
this user a member?" now also lets a platform admin through, as its owner,
when they aren't a member. Members' own roles are unchanged, and nobody else
gets in.

Shared files, each change tagged:

- `src/lib/orbit-context.tsx`: `WorkspaceOverride`
- `src/routes/_app.tsx`: the wrapper, the strip, Super Admin allowed in the app
  while inside, no inactive/overdue lock while inside
- The menu entry: `src/routes/_app.admin.tsx`, `src/components/orbit/admin-sidebar.tsx`,
  `src/components/orbit/admin-topbar.tsx` (its title), `src/lib/admin-sections.ts`
- `src/components/orbit/app-topbar.tsx`: the Admin view badge
- `src/features/users/access.server.ts`: `isPlatformAdmin` exported
- Server checks: `users.server.ts` (`isWorkspaceOwner`), `ai-posts.server.ts`,
  `common-replies.server.ts`, `human-touch/settings.server.ts`,
  `knowledge-import.functions.ts`, `byok/keys.server.ts`,
  `accounting/user-report.server.ts`, and in `src/lib`:
  `agent-deployments`, `billing` (Plan ↔ Subscription mode switch),
  `email-marketing`, `email-settings`, `inbox` (Meta sync), `journeys`,
  `segments`, `team`, `webchat/functions`, `workspace-branding`,
  `meta-oauth`, `tiktok-oauth`.

Not opened to the admin: starting a payment (`sslcommerz.functions.ts`).

## Database functions

Some database functions check membership themselves (`auth.uid()`), so they
refused the admin inside an account. Migration
`migrations/20261114000000_admin_workspace_db_access.sql` lets a platform admin
through in six of them, the same way the server code does:

| Function                                                       | Where                       |
| -------------------------------------------------------------- | --------------------------- |
| `match_contacts_for_segment`, `recount_segment`                | Segments preview and count  |
| `workspace_plan_snapshot`                                      | Billing page's plan details |
| `configure_webchat_chat_agents`, `disable_webchat_chat_agents` | Web Chat agent deploy / off |
| `increment_usage`                                              | Playground usage counter    |

Only the membership check changes; it doesn't copy the function bodies but
edits each one as it is in that database (live and local differ), and stops
without changing anything if a check isn't where expected. Members are
unaffected.

Left closed on purpose: changing the plan (`change_workspace_plan`) stays the
workspace's owners and admins only.

## Undo

- Code: `git revert <commit>`.
- Database: run `migrations/20261114000000_admin_workspace_db_access.rollback.sql`
  (puts the six checks back exactly as they were).
