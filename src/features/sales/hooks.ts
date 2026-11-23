// [SALES · Ahasanul] Data hooks for the Shop page, the customer record in the
// order form, and the Pending count on the Orders page.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useWorkspaceId } from "@/lib/orbit-context";

import {
  customerByPhoneFn,
  listCustomersFn,
  listSalesOrdersFn,
  listSoldProductsFn,
  pendingCountFn,
  salesReportFn,
  shopStatsFn,
} from "./sales.functions";
import { phoneKey, type CustomerSort, type ProductSort, type SalesFilter } from "./types";

/** Under "orders", so every order change refreshes these too. */
const ROOT = ["orders", "sales"];

const ready = (f: SalesFilter) => !!f.from && !!f.to && f.from <= f.to;

export function useSalesReport(filter: SalesFilter) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(salesReportFn);
  return useQuery({
    queryKey: [...ROOT, "report", workspaceId, filter],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, ...filter } }),
    enabled: !!workspaceId && ready(filter),
  });
}

export function useSoldProducts(filter: SalesFilter, opts: { search?: string; sort: ProductSort }) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listSoldProductsFn);
  return useQuery({
    queryKey: [...ROOT, "products", workspaceId, filter, opts],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, ...filter, ...opts } }),
    enabled: !!workspaceId && ready(filter),
  });
}

export function useCustomers(filter: SalesFilter, opts: { search?: string; sort: CustomerSort }) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listCustomersFn);
  return useQuery({
    queryKey: [...ROOT, "customers", workspaceId, filter, opts],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, ...filter, ...opts } }),
    enabled: !!workspaceId && ready(filter),
  });
}

export function useSalesOrders(
  filter: SalesFilter,
  opts: { status?: string; product?: string; phone?: string; search?: string },
  enabled = true,
) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listSalesOrdersFn);
  return useQuery({
    queryKey: [...ROOT, "orders", workspaceId, filter, opts],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, ...filter, ...opts } }),
    enabled: enabled && !!workspaceId && ready(filter),
  });
}

/** Each Page's numbers over some days (the Shops tab). */
export function useShopStats(range: { from: string; to: string }) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(shopStatsFn);
  return useQuery({
    queryKey: [...ROOT, "shops", workspaceId, range],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, ...range } }),
    enabled: !!workspaceId && !!range.from && range.from <= range.to,
  });
}

/** The record of the phone number typed in the order form (null: none to look up). */
export function useCustomerByPhone(phone: string) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(customerByPhoneFn);
  const key = phoneKey(phone);
  return useQuery({
    queryKey: [...ROOT, "by-phone", workspaceId, key],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, phone } }),
    enabled: !!workspaceId && !!key && key.length === 10,
  });
}

export function usePendingCount() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(pendingCountFn);
  return useQuery({
    queryKey: [...ROOT, "pending", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}
