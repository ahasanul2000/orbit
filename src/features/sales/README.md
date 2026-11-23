# Shop (sales) `[SALES · Ahasanul]`

The Shop page (sidebar → **Shop**, `/sales`) and the customer record shown on
orders. Orders themselves are managed on the Orders page; this page is the
numbers, products, customers and shops.

## For the team

One **filter** at the top is shared by Overview, Products and Customers, so a
Page's shop can be seen on its own everywhere:

- **Days**: Today, the last 7 or 30 days, this month, or any dates.
- **Page**: all Pages, or one (one Page = one shop).
- **Where the orders came from**: all, made by the team (inbox Create order,
  Orders page New order), the Messenger Order button (checkout), or the Shop
  link. Told by who made the order and whether it has a chat; nothing extra is
  stored.

The Products and Customers tables (and a product's or customer's orders) are
data tables: click a column heading to sort by it (again for the other way, a
third time for the list's own order), and the rows come in pages (10, 25, 50
or 100 a page). Up to 1000 products, 1000 customers and 2000 orders are
loaded; narrow the days or search for the rest.

Tabs:

- **Overview**: coloured cards (Sales, Orders and how many are pending,
  Average order, Delivered, Cancelled %, Returned %); the best day, best Page
  and best product; Sales by day; Orders by status (every status); Sales by
  page (click a Page to see only it); Where orders came from (chat by the
  team, Order button, shop website: orders and sales); Best-selling products
  (top 5, "See every product" opens Products); Orders made by (each team
  member; "Customer (shop or Order button)" for orders the customer placed).
  **Excel**: the numbers, with every sold product (code, pieces, orders,
  sales) and what the filter picked. Chart colours are in `colors.ts`: a
  status, a source or a Page keeps its colour whatever the filter.
- **Products**: every product sold: pieces, orders, sales (product prices, no
  delivery charge), share of the sales, last sold. Search by name or code;
  sort by sales, pieces, orders or latest. Items typed in by hand count by
  their name. Click a product to see its orders in a side panel (every
  status, so there can be more than the sold count).
- **Customers**: one row per phone number with **Ordered from**: each Page
  and way they ordered through, as coloured chips (Chat (team), Order button,
  Shop website), their orders, delivered, cancelled, returned and what they
  bought, over the filter's orders. Search by name or phone; sort by latest
  order, bought the most, most orders, or most cancelled / returned. Click a
  customer to see their orders in a side panel.
- **Shops**: each Facebook Page's public shop and its last 30 days (see
  `src/features/shop`). The filter isn't shown here; **See numbers** sets it
  to that Page and opens Overview.

**A product's or customer's orders** (side panel): every status within the
filter, with a status filter and a search by order number, name or phone.
Click an order for its full details and status buttons (the Orders page's
panel). **Excel**: one row per product line with the order's details,
delivery and total once per order.

**Sales** counts Confirmed, Paid, Shipped and Delivered orders, delivery charge
included. Pending, Cancelled and Returned orders aren't counted (Analytics'
revenue follows the same rule). Days are Bangladesh days.

**Cancelled %** is of all the range's orders. **Returned %** is of the parcels
that reached the end: delivered or returned.

## Customer record

A customer is a phone number: its last 10 digits, so +880 1711-000000,
8801711000000, 01711000000 and Bangla digits are the same person. Shown:

- on each order (Orders page side panel): the number's _other_ orders;
- in the Orders list: **New** (no other order) or **Risky** (at least half of
  the other orders cancelled or returned);
- in the Create order form, once a full number is typed.

## Who sees what

The owner (and the Super Admin inside the account) sees every order. A helper
with the **Orders** permission sees the orders of the Pages assigned to them
and orders not tied to any Page, the same as the Orders page; the server checks
it. Their customer records count only those orders too.

## Files

- `types.ts`: phone key, flags, the report's types and sums, Excel rows.
- `sales.server.ts`: database (customer record, Customers, report, sold
  products, a product's or customer's orders, each shop's numbers, Pending
  count). `sales.functions.ts`: server functions and the access check.
- `filter-state.ts` (the shared filter), `hooks.ts` and `colors.ts` (chart
  colours); `components/sales-page.tsx` (the page and its tabs),
  `sales-filters.tsx` (the filter bar), `data-table.tsx` (sorting and pages;
  rules in `../table.ts`), `overview-panel.tsx`, `orders-sheet.tsx` (a
  product's or customer's orders), `products-panel.tsx`, `customers-panel.tsx`,
  `customer-record.tsx`. The Shops tab is `src/features/shop/components/shops-panel.tsx`.
- Phone lookups use the index `orders_workspace_phone_key_idx` (migration
  `20261118000000_add_shop_pages.sql`); its expression must match
  `phoneKeySql()`.

## Later

- Courier (Steadfast / Pathao / RedX), delivery charge inside / outside Dhaka,
  and auto-cancel of old Pending orders: next version.
- Profit (needs Inventory's cost price filled in).
