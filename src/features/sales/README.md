# Sales `[SALES · Ahasanul]`

The Sales page (sidebar → **Sales**, `/sales`) and the customer record shown on
orders.

## For the team

One **filter** at the top is shared by Overview, Orders, Products and Customers, so a
Page's shop can be seen on its own everywhere:

- **Days**: Today, the last 7 or 30 days, this month, or any dates.
- **Page**: all Pages, or one (one Page = one shop).
- **Where the orders came from**: all, made by the team (inbox Create order,
  Orders page New order), the Messenger Order button (checkout), or the Shop
  link. Told by who made the order and whether it has a chat; nothing extra is
  stored.

The Orders, Products and Customers tables are data tables: click a column
heading to sort by it (again for the other way, a third time for the list's
own order), and the rows come in pages (10, 25, 50 or 100 a page). Up to
2000 orders, 1000 products and 1000 customers are loaded; narrow the days or
search for the rest.

Tabs:

- **Overview**: cards (Sales, Orders and how many are pending, Average order,
  Delivered, Cancelled %, Returned %), Sales by day, By page (click a Page to
  see only it), Best-selling products (top 10, "See every product" opens
  Products), Orders made by (each team member; "Customer (shop or Order
  button)" for orders the customer placed). **Excel**: the numbers, with
  every sold product (code, pieces, orders, sales) and what the filter picked.
- **Orders**: every order the filter picks, any status (status filter, search
  by order number, name or phone): date, customer, items, total, status, Page,
  where it came from and who made it. Click an order for its full details and
  status buttons (the Orders page's panel). **Excel**: one row per product
  line with the order's details, delivery and total once per order.
- **Products**: every product sold: pieces, orders, sales (product prices, no
  delivery charge), share of the sales, last sold. Search by name or code;
  sort by sales, pieces, orders or latest. Items typed in by hand count by
  their name. Click a product to see its orders (every status, so there can be
  more than the sold count).
- **Customers**: one row per phone number with the Pages (shops) they bought
  through, their orders, delivered, cancelled, returned and what they bought,
  over the filter's orders. Search by name or phone; sort by latest order,
  bought the most, most orders, or most cancelled / returned. Click a customer
  to see their orders.
- **Shops**: each Facebook Page's public shop (see `src/features/shop`). The
  filter isn't shown here.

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
  products, the Orders tab, Pending count). `sales.functions.ts`: server functions and the access check.
- `filter-state.ts` (the shared filter) and `hooks.ts`;
  `components/sales-page.tsx` (the page and its tabs), `sales-filters.tsx`
  (the filter bar), `data-table.tsx` (sorting and pages; rules in
  `../table.ts`), `overview-panel.tsx`, `orders-panel.tsx`, `products-panel.tsx`,
  `customers-panel.tsx`, `customer-record.tsx`.
- Phone lookups use the index `orders_workspace_phone_key_idx` (migration
  `20261118000000_add_shop_pages.sql`); its expression must match
  `phoneKeySql()`.

## Later

- Courier (Steadfast / Pathao / RedX), delivery charge inside / outside Dhaka,
  and auto-cancel of old Pending orders: next version.
- Profit (needs Inventory's cost price filled in).
