# Accounting (per-user AI billing)

Admin → Billing → **Accounting** (`/admin?section=accounting`). Every AI reply is recorded
with the model that actually answered, its tokens and its cost, so each user
can be billed for exactly what they used. The report shows each user's cost
over any dates, in taka only (costs are stored in dollars, the way AI is
billed, and converted for display), with an Excel download and a printable
invoice per user.

Built by Ahasanul. Every change outside this folder is marked
`[ACCOUNTING · Ahasanul]`:

```bash
grep -rn "ACCOUNTING · Ahasanul" src migrations
```

## Workspace page (for every user)

Sidebar → **Accounting** (`/accounting`), next to Billing. Each user sees their
own AI cost in this workspace, in taka only: totals, by feature, by Page or
channel, by day, and every reply (paged), with an Excel file and an invoice.
Workspace **owners and admins** also get a **Team** tab: every member's total,
search, Excel, and a click into any member's details. The server decides from
the login who may see what (`user-report.server.ts`); members can't see the
team or anyone else. "Who pays" is the same rule as the platform report
(`BILLED_ROWS`), so both always agree.

## Who pays

| Reply                                                                                   | Billed to                                       |
| --------------------------------------------------------------------------------------- | ----------------------------------------------- |
| AI Posts (text, image), agent playground                                                | The signed-in user who ran it                   |
| Inbox auto-reply (Messenger, Instagram, WhatsApp, TikTok, web chat), comment auto-reply | The owner of the Page or channel it answered on |

A Page's owner is the user picked in the report (`ai_usage_owners`), else the
user who connected it (`integrations.metadata.connected_by`, saved on connect
from now on). Pages connected before this have no `connected_by`: the report
lists them under "Pick who pays for these Pages" until an owner is picked.
The owner is worked out when the report is read, so picking one also bills
that Page's earlier replies.

`connected_by` is saved on every way of connecting: the Facebook login, picking
a Page from the list, and entering credentials. Reconnecting keeps the first
person who connected it.

A reply whose Page is gone has no Page to bill: disconnecting a Page deletes
it, and that clears the reply's `integration_id`. Such a reply, and any other
reply with no user and no Page, goes to its workspace's owner. Only replies
with no workspace at all stay "Not assigned".

## What it costs

| Route                    | Cost                                                           |
| ------------------------ | -------------------------------------------------------------- |
| OpenRouter               | OpenRouter's own figure for the call (`usage.cost`)            |
| Provider's own key       | Tokens × the model's price from OpenRouter's public model list |
| Powerful Orbit AI (Free) | 0 (self-hosted)                                                |

A call whose price can't be worked out is recorded with its tokens and no
cost, and the report counts it. Dollars become taka at the rate set on the
report page (`platform_settings.ai_usage_usd_to_bdt`, 122 until set).

Not counted: knowledge-base embeddings (self-hosted, free).

## AI balance

The admin Accounting page shows what is left on the OpenRouter account that
pays for Orbit's AI, in dollars only (platform admins only; customers don't see
it). Under $2 (`LOW_BALANCE_USD`) the card turns red: "Balance low — add your
token" with an Add credit button. The balance is OpenRouter's `/credits`
(bought minus used), read at most every 15 minutes. With OpenRouter off or
unreachable the card is hidden. No migration.

### Low-balance alert in the top bar

Tagged `[AI-BALANCE-ALERT · Ahasanul]`. An alert icon sits in the top bar of
every page; it is plain and does nothing while the balance is fine. Under $2
it turns red (`components/balance-alert.tsx`, server function
`getBalanceAlert`). Hover or click shows the message; it also opens by itself,
and again every 15 minutes after it is closed, until the balance is topped up.
The Super Admin's message also shows the dollars left; customers see only the
message.

| Who                                    | Balance read           | Message                                                           |
| -------------------------------------- | ---------------------- | ----------------------------------------------------------------- |
| Super Admin (admin panel, or Orbit AI) | Platform OpenRouter    | API key balance is low — please recharge it [Add credit]          |
| Customer answering with Orbit AI       | Platform OpenRouter    | AI balance low — please add personal API Key or contact admin!    |
| Customer answering with its own key    | Its own OpenRouter key | Your API key balance is low — please recharge it or contact admin |

A customer's own key of another provider has no balance anyone can read, so
no alert. For the same reason AI keys now offers only OpenRouter for new keys
(`ADDABLE_PROVIDERS` in `src/features/byok/types.ts`); a key saved before
stays shown and keeps working.

Shared files: `src/components/orbit/app-topbar.tsx` and
`src/components/orbit/admin-topbar.tsx` (the icon).

## Files

| File                                            | What it does                                                    |
| ----------------------------------------------- | --------------------------------------------------------------- |
| `types.ts`                                      | Shapes, feature names, CSV (safe for the browser)               |
| `record.server.ts`                              | Reads usage off each reply (plain or streamed) and writes a row |
| `pricing.server.ts`                             | Model prices from OpenRouter, cached for six hours              |
| `report.server.ts`                              | Monthly report, Page owners, the taka rate                      |
| `accounting.functions.ts`                       | Server functions (platform admins only)                         |
| `components/accounting-tab.tsx`                 | The admin page                                                  |
| `balance*.ts`, `components/ai-balance-card.tsx` | The AI balance card                                             |
| `components/balance-alert.tsx`                  | The low-balance alert in the top bar                            |

`aiChat()` in `src/lib/ai-provider.server.ts` hands every successful reply
to `observeUsage()`. Callers pass who it is for as `aiChat(body, usage)`.
Recording never breaks a reply: errors are swallowed, and if the table is
missing it pauses for ten minutes.

## Deploying

Run `migrations/20261012000000_add_ai_usage.sql` as the role the app connects
with. It only adds two tables and can be run twice. To undo it, run
`migrations/20261012000000_add_ai_usage.rollback.sql`. Until the migration
runs, the app works as before and simply records nothing.

## Tests

```bash
npx vitest run src/features/accounting
```
