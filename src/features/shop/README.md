# Shop pages `[SHOP · Ahasanul]`

A public shop for each Facebook Page: its Inventory products, a cart, and a
Cash on Delivery order form. Orders land on the Orders page like any other.

## For the team

- **Shop** (sidebar, `/sales`) → **Shops** tab: one row per Facebook Page. The owner (and the
  Super Admin) sees every Page; a helper with the **Orders** permission sees
  only the Pages assigned to them, and the server checks the same.
- Each row: its number (#), open / off / Page disconnected (and what to fix),
  the shop's **phone number** under its name (the owner clicks it to add or
  change it; 01XXXXXXXXX, +880 and Bangla digits are tidied; empty clears it;
  a shop gets one once it has been switched on), the on/off
  switch, customers, orders (and pending) and sales of the last 30 days,
  products and how many have stock, the last order, and buttons to copy or
  open the link and to see the numbers (Overview for that Page only). The
  table sorts by any column and comes in pages, so many Pages stay tidy. A
  Page has the same colour dot here as on the Overview charts.
- The owner switches a shop on; the first time, it gets its link
  `/shop/<page-name>` (for example `/shop/foton-bangladesh-aci-motors-ltd`).
  Anyone who sees the Page can copy it. Switching off closes the shop; the link
  stays the same when it's back on.
- **Which products**: active Inventory _products_ (not services) assigned to
  that Page, plus the common ones (assigned to no Page).
- A product can be ordered only with a **fixed price above 0** and **stock**
  (or stock tracking off). Others show "Message us for the price" or
  "Out of stock".

## The shop page

Looks like an online store: a header with the page's name, search, language,
Messenger and a cart with its count; a welcome banner with "Cash on Delivery";
filters (category, quick price ranges or min/max, in stock only, on sale) in
a side bar on wide screens and a panel on phones; sorting by price; product
cards with the discount %, stock and a soft colour when there's no photo; and
a checkout with the delivery details and the order summary side by side on
wide screens. Texts are in Bangla and English (`SHOP_TEXT` in `types.ts`).

## Stock follows orders

Every confirmed order (and one further on) holds its Inventory products out
of stock: orders from the inbox, the Messenger order button and the shop alike.
`[SALES · Ahasanul]` A shop order starts **Pending** and holds nothing until
the team confirms it.

| Change                              | Stock               |
| ----------------------------------- | ------------------- |
| New order from the team (Confirmed) | taken               |
| New shop order (Pending)            | nothing yet         |
| Pending → Confirmed                 | taken               |
| Cancelled, or Returned              | put back            |
| Un-cancelled                        | taken again         |
| Items or quantities edited          | only the difference |
| Paid / Shipped / Delivered          | no change           |

Each order remembers what it took (`orders.stock_taken`), so nothing is taken
twice. Orders made before this feature have `NULL` there and never touch
stock. A shop order can't ask for more than is in stock, even while Pending
(the customer is told what's left); the team's own orders, and confirming a
Pending one, can take it below zero (the page warns). Products that
don't track stock are left alone.

## Safety

- No login on the shop. Prices and names always come from Inventory, never
  from the browser.
- One phone number: at most 3 shop orders per Page per hour.
- Shop orders have no chat, so the customer gets no status messages; the
  team gets a notification and calls the number.

## Files

- `stock.ts` (rules) and `stock.server.ts` (runs inside the order's
  transaction; called from `orders.server.ts`).
- `shop.server.ts`, `shop.functions.ts`, `types.ts`.
- `components/shop-page.tsx` (public page, route `src/routes/shop.$slug.tsx`)
  and `components/shops-panel.tsx` (the Shop page's Shops tab; the page is
  `src/features/sales/components/sales-page.tsx`, route `src/routes/_app.sales.tsx`).
- Migration `migrations/20261124000000_add_shop_phone.sql` (+ rollback):
  column `shops.phone`.
- Migration `migrations/20261118000000_add_shop_pages.sql` (+ rollback):
  table `shops`, column `orders.stock_taken`, and the index
  `orders_workspace_phone_key_idx` for the customer record.

## Later

- Delivery charge (inside / outside Dhaka).
- Product variants (none in use yet).
- Let the AI send the shop link in Messenger.
