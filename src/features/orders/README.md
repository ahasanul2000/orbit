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

## Meta's rules

- The message goes into the chat the order came from, as a normal message, only
  within the reply window: 24 hours after the customer's last message on
  Messenger, Instagram and WhatsApp (48 on TikTok, none on Web chat). Outside it
  nothing is sent; the history shows why.
- It is never sent with the `HUMAN_AGENT` tag (it isn't typed by a person).
- Only order updates, no offers. The customer can be turned off per order.

**Next phase:** sending after 24 hours needs Meta-approved utility templates
(`pages_utility_messaging`). Not built yet.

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
| `hooks.ts`                           | Data hooks                                                  |
| `components/orders-page.tsx`         | The page: list, filters, tabs                               |
| `components/order-detail-sheet.tsx`  | One order: status, details, history                         |
| `components/order-form-dialog.tsx`   | Create / edit form                                          |
| `components/create-order-button.tsx` | The inbox button                                            |
| `components/templates-panel.tsx`     | Customer messages                                           |

Database: `migrations/20261114010000_add_order_management.sql` adds columns to
the existing `orders` table (its own columns, and Analytics' revenue from it,
are unchanged) and two tables: `order_events` (history) and
`order_message_templates`.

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

Not changed: Inventory stock (an order doesn't reduce it).

## Undo

- Code: `git revert <commit>`.
- Database: `migrations/20261114010000_add_order_management.rollback.sql`
  (removes the added columns and the two tables; deletes their data).
