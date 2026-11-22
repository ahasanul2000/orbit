# Order management

Orders made from customers' chats, and a message to the customer each time an
order's status changes.

- **Orders page** (`/orders`, sidebar → Orders): every order with search (order
  number, name, phone), filters (status, page, dates), and a side panel per
  order with its details, the status buttons, Edit, and its full history:
  status changes and every message to the customer (Sent, Failed, or Not sent
  and why). **New order** adds one not linked to a chat (no message is sent).
- **Inbox → Create order** (chat header): the customer's name, phone and page
  are filled in from the chat. Items come from Inventory with their price (or a
  custom item), plus quantity, delivery charge, address, internal note, the
  message language (বাংলা / English) and "Message the customer" on/off.
- **Customer messages** (Orders page tab): the message for each status in
  Bangla and English, each on or off. Fields: `{name}` `{order}` `{total}`
  `{items}`. Owner only.

Statuses: Confirmed (a new order starts here and the customer gets that
message), Paid, Shipped, Delivered, Cancelled. Order numbers run 1001, 1002, …
per workspace. Prices are in Taka.

`[SALES · Ahasanul]` Two more, with no customer message:

- **Pending**: a shop order waits here until the team calls and presses
  **Confirm** (or **Cancel order**). The Orders page says how many are
  waiting. Nothing moves back to Pending.
- **Returned**: the parcel came back; only a Shipped or Delivered order can be
  returned.

Each order shows its **customer record**: the other orders of the same phone
number (+880 / 880 / 01…, Bangla digits too), how many were delivered,
cancelled or returned, and what they bought. "New" marks a first order,
"Risky" a number with half its orders cancelled or returned. The Create order
form shows it as soon as a full number is typed. Details:
`src/features/sales/README.md`.

## Meta's rules

- Within the reply window (24 hours after the customer's last message on
  Messenger, Instagram and WhatsApp; 48 on TikTok; none on Web chat) the message
  goes into the chat the order came from as a normal message, in the order's
  language.
- After that, only on **Messenger** and only with the page's **Meta-approved
  utility template** for that status, in English (Bangla templates risk
  rejection). Without one nothing is sent; the history says why.
- Never with the `HUMAN_AGENT` tag (it isn't typed by a person).
- Only order updates, no offers. The customer can be turned off per order, and
  a customer who writes only "stop" / "বন্ধ" / "unsubscribe" in the chat gets no
  more messages for that order (turned off automatically).

### After 24 hours: Meta utility templates

Orders → Customer messages → **After 24 hours (Messenger)**: each connected
Facebook Page with its five templates at Meta. **Send to Meta** (owner) sends
the English texts as utility templates (named fields `{{name}}` …); **Check
Meta's answer** fetches Approved / Waiting / Rejected and why. An edited text is
sent as a new template (its name follows the text); until it's approved the old
approved one is still used. Meta calling one "marketing" shows it as rejected.

The page must be connected with `pages_utility_messaging`. Until Meta approves
that permission for the app, it's asked only when a Super Admin connects a page
(an app role can use it in development); after approval set
`META_REQUEST_UTILITY_SCOPE=true` on the server so every customer's connection
asks for it. Video script and App Review texts:
`permission_video/PAGES_UTILITY_MESSAGING_SCRIPT.md`.

## Who can do what

- Owner (and the Super Admin inside the account): everything.
- Helper with the new **Orders** permission (Users → permissions): sees,
  creates, edits and updates orders of their assigned channels (and orders not
  linked to a chat). Only the owner changes the message texts.

## Files

| File                                 | What it does                                                |
| ------------------------------------ | ----------------------------------------------------------- |
| `types.ts`                           | Statuses, default messages, filling a message in            |
| `orders.functions.ts`                | Server functions and the access checks                      |
| `orders.server.ts`                   | Database: orders, history, numbering, templates             |
| `send.server.ts`                     | Sends the message into the chat, with the reply-window rule |
| `meta-templates.server.ts`           | Meta utility templates: send, check, send with one          |
| `components/meta-approval-panel.tsx` | After 24 hours: each page's templates at Meta               |
| `hooks.ts`                           | Data hooks                                                  |
| `components/orders-page.tsx`         | The page: list, filters, tabs                               |
| `components/order-detail-sheet.tsx`  | One order: status, details, history                         |
| `components/order-form-dialog.tsx`   | Create / edit form                                          |
| `components/create-order-button.tsx` | The inbox button                                            |
| `components/templates-panel.tsx`     | Customer messages                                           |

Database: `migrations/20261114010000_add_order_management.sql` adds columns to
the existing `orders` table (its own columns, and Analytics' revenue from it,
are unchanged) and two tables: `order_events` (history) and
`order_message_templates`. `migrations/20261115000000_add_order_meta_templates.sql`
adds `order_meta_templates` (each page's templates at Meta).

Built by Ahasanul. Every change outside this folder is marked
`[ORDERS · Ahasanul]`:

```bash
grep -rn "ORDERS · Ahasanul" src
```

- `src/routes/_app.orders.tsx` (the route), `src/routeTree.gen.ts` (generated)
- `src/lib/navigation.ts`: the menu item
- `src/routes/_app.inbox.tsx`: the Create order button (2 lines)
- `src/features/users/`: the Orders permission (`types.ts`, `users.functions.ts`,
  `permissions.ts`, `components/users-page.tsx`)
- `src/lib/meta-oauth.server.ts`, `src/lib/meta-oauth.functions.ts`: ask for
  `pages_utility_messaging` (Super Admin, or everyone with the env setting)

Inventory stock follows orders (taken on create, put back on cancel): see `src/features/shop/README.md` `[SHOP · Ahasanul]`.

## Undo

- Code: `git revert <commit>`.
- Database: `migrations/20261115000000_add_order_meta_templates.rollback.sql`,
  then `migrations/20261114010000_add_order_management.rollback.sql` (removes
  the added columns and tables; deletes their data). Templates already at Meta
  stay there.
