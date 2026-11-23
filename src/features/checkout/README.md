# Messenger order button & checkout

Tag in shared files: `[CHECKOUT · Ahasanul]`. Built on top of Orders (`src/features/orders`).

## What it does

1. **Order button** — a Messenger message with two buttons:
   - **🛒 Order Now** opens the checkout page (a tall Messenger webview).
   - **❌ Cancel** sends the customer one polite reply (Bangla or English).
     If they already ordered from that button, the order is **not** cancelled: the reply says
     order #… is placed and to write here to cancel it, and the team gets a notification to
     decide (cancel it on the Orders page if needed).

   Who sends it:
   - An agent, from the inbox chat header ("Order button"). Needs the Orders permission and the channel, same as "Create order". The agent can pick a product, or let the customer choose.
   - The AI, when switched on for the Page (see below).

2. **Checkout page** — `/checkout/<token>`, public, phone-first.
   - Fields: name (prefilled), mobile number (BD format, `+880…` accepted), full address, email (optional), and products with quantity.
   - Prices always come from Inventory, never from the form.
   - **আমাদের শপ দেখুন / Visit our shop** (top right) opens the Page's public shop when it's on
     (`src/features/shop`). An order placed there isn't tied to the chat.
3. **When the form is sent:**
   - An order is made with the Orders feature's own `createOrder`:
     - Status Confirmed, numbered like any order.
     - "by" is empty (the customer), with the note "Placed by the customer from the Messenger order form".
     - The Confirmed message goes out through the normal order messages (24-hour rule, Meta template after that, customer STOP).
   - The contact gets the phone, email (`contacts.email`) and address (`custom_fields.address`), lead score 90 and tag `order`, so it shows as a hot lead on the Leads page.
   - Every member who handles that channel (and the owner) gets a notification, and an open inbox refreshes.
4. **AI sends the button** — on by default.
   - Per Facebook Page in **Orders → Customer messages → "Order button from the AI"** (owner only). Can be turned off if not wanted. The setting is saved as `integrations.metadata.ai_order_button`.
   - When on, and a Messenger customer clearly asks to order (`intent.ts`: "অর্ডার করতে চাই", "order korbo", "I want to order", …):
     - The AI is told to point them to Order Now and never to say the order is placed.
     - After its reply the button goes out. Not again while the chat's last
       button (24 hours) is still open; once the customer orders from it or taps
       Cancel, the next ask gets a new button (a second order, a change of mind).
     - The product the chat was about comes already picked in the checkout
       (`pick-product.ts`): the newest of the chat's last 6 messages that names
       one Inventory product, by its name or its code (e.g. "J113"). When a
       message names several (9mm and 19mm), or none do, the customer picks.

## Meta rules kept

- Messenger only.
- Sent only within 24 hours of the customer's last message, as a standard `RESPONSE`. Never with a message tag.
- Button titles stay within 20 characters.
- `messenger_extensions` is not used, so the domain doesn't need whitelisting. The page's Close button uses `MessengerExtensions.requestCloseBrowser` if present, else `window.close()`.

## The link

- The token is signed (HMAC-SHA256), lasts 48 hours, and holds the workspace, chat and product. Nothing is stored for it.
- **Secret:** `CHECKOUT_LINK_SECRET`, else `BYOK_ENCRYPTION_KEY`, else `JWT_SECRET`. Nothing new is needed in `.env`. Changing the secret makes links already sent invalid.
- A link stops working:
  - after its order (checked inside the order-number lock, so a double tap can't make two);
  - after the customer taps Cancel;
  - when the Page is disconnected;
  - after 48 hours.

## Files

| File                             | What                                                                |
| -------------------------------- | ------------------------------------------------------------------- |
| `types.ts`                       | Texts (bn/en), phone/email checks, shared types                     |
| `token.server.ts`                | Make / read the signed link                                         |
| `pick-product.ts`                | Which product the chat named (for the AI's button)                  |
| `button.server.ts`               | Send the button message (uses Orders' `loadChat` for the 24h check) |
| `postback.server.ts`             | Cancel tap from the webhook                                         |
| `notify.server.ts`               | Notification for the team                                           |
| `checkout.server.ts`             | Checkout page data, placing the order, contact + notifications      |
| `intent.ts`, `ai.server.ts`      | AI: "wants to order?" and the per-page switch                       |
| `checkout.functions.ts`          | Server functions                                                    |
| `components/`                    | Inbox button, checkout page, AI switch panel                        |
| `src/routes/checkout.$token.tsx` | The public page's route                                             |

Shared files touched (tagged):

- `src/lib/meta-webhook.server.ts`: the Cancel tap, plus the AI button around `runAgentTurn`.
- `src/routes/_app.inbox.tsx`: the button.
- `src/features/orders/send.server.ts`: `loadChat` split out, with no change in behaviour.
- `src/features/orders/orders.server.ts`: `createOrder` accepts a customer order with no agent and allows one per link.
- `src/features/orders/components/templates-panel.tsx`: the AI switch panel.
- `src/routeTree.gen.ts`: generated.

## Undo

- `git revert <commit>`. No database migration.
- The AI switch values stay in `integrations.metadata` and are harmless. To remove them:
  `update public.integrations set metadata = metadata - 'ai_order_button';`
