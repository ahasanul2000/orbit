# Sales `[SALES · Ahasanul]`

The Sales page (sidebar → **Sales**, `/sales`) and the customer record shown on
orders.

## For the team

- **Overview**: the numbers for Today, the last 7 or 30 days, this month, or
  any dates, for all Pages or one.
  - Cards: Sales (taka), Orders (and how many are pending), Average order,
    Delivered (taka), Cancelled %, Returned %.
  - Sales by day (chart), By page, Best-selling products (top 10), Orders made
    by (each team member; "Customer (shop or Order button)" for orders the
    customer placed).
  - **Excel**: the same numbers as a spreadsheet.
- **Customers**: one row per phone number with their orders, delivered,
  cancelled, returned and what they bought. Search by name or phone; sort by
  latest order, bought the most, most orders, or most cancelled / returned.
- **Shops**: each Facebook Page's public shop (see `src/features/shop`).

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
- `sales.server.ts`: database (customer record, Customers, report, Pending
  count). `sales.functions.ts`: server functions and the access check.
- `hooks.ts`; `components/sales-page.tsx` (the page and its tabs),
  `overview-panel.tsx`, `customers-panel.tsx`, `customer-record.tsx`.
- Phone lookups use the index `orders_workspace_phone_key_idx` (migration
  `20261118000000_add_shop_pages.sql`); its expression must match
  `phoneKeySql()`.

## Later

- Courier (Steadfast / Pathao / RedX), delivery charge inside / outside Dhaka,
  and auto-cancel of old Pending orders: next version.
- Profit (needs Inventory's cost price filled in).
