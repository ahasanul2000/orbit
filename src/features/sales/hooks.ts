// [SALES · Ahasanul] Data hooks for the Sales page, the customer record in the
// order form, and the Pending count on the Orders page.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useWorkspaceId } from "@/lib/orbit-context";

import {
  customerByPhoneFn,
  listCustomersFn,
  pendingCountFn,
  salesReportFn,
} from "./sales.functions";
import { phoneKey, type CustomerSort } from "./types";

/** Under "orders", so every order change refreshes these too. */
const ROOT = ["orders", "sales"];

export function useSalesReport(range: { from: string; to: string; integrationId?: string }) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(salesReportFn);
  return useQuery({
    queryKey: [...ROOT, "report", workspaceId, range],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, ...range } }),
    enabled: !!workspaceId && !!range.from && !!range.to && range.from <= range.to,
  });
}

export function useCustomers(opts: { search?: string; sort: CustomerSort }) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listCustomersFn);
  return useQuery({
    queryKey: [...ROOT, "customers", workspaceId, opts],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, ...opts } }),
    enabled: !!workspaceId,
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
