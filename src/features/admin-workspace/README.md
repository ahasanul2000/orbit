# Admin inside a customer's workspace

Super Admin → **Users** → a row's ⋯ menu → **Enter workspace**. The whole app
(sidebar, every page) then runs on that customer's workspace, and the Super
Admin works it as its owner: see, add, edit, delete, reply. The customer isn't
told, and the admin is **not** added as a member (no Team list entry).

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

**Exit** goes back to Admin → Users. Being inside is kept for that browser tab
only (`sessionStorage`): a refresh stays inside; a new tab, Exit or signing
out leaves. The Super Admin panel (`/admin`) always stays the admin's own.

AI used while inside is billed to the customer's workspace, like any of its
own use (in its Accounting the rows show the admin as the user).

## How it works

| Piece                                 | What it does                                                         |
| ------------------------------------- | -------------------------------------------------------------------- |
| `admin-view.ts`                       | Which workspace the admin is inside (this tab only)                  |
| `admin-workspace.functions.ts`        | Loads that workspace and its owner; platform admins only             |
| `components/admin-workspace-view.tsx` | Wraps the app with the workspace (as owner), the strip, badge, title |

`WorkspaceOverride asOwner` in `src/lib/orbit-context.tsx` gives every page
that workspace with owner rights. On the server, each check that asked "is
this user a member?" now also lets a platform admin through, as its owner,
when they aren't a member. Members' own roles are unchanged, and nobody else
gets in.

Shared files, each change tagged:

- `src/lib/orbit-context.tsx`: `asOwner` on `WorkspaceOverride`
- `src/routes/_app.tsx`: the wrapper, the strip, Super Admin allowed in the app
  while inside, no inactive/overdue lock while inside
- `src/routes/_app.admin.tsx`: Users → Enter workspace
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

## Known gaps (need a database change)

A few database functions check membership themselves (`auth.uid()`), so they
still refuse the admin inside an account: Segments preview and count
(`match_contacts_for_segment`, `recount_segment`), the Billing page's plan
details (`workspace_plan_snapshot`), Web Chat agent deployment
(`configure_webchat_chat_agents`, `disable_webchat_chat_agents`), changing the
plan (`change_workspace_plan`) and the playground's usage counter
(`increment_usage`, already ignored on failure).

No migration.

## Undo

`git revert <commit>`; nothing in the database to undo.
