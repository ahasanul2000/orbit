// [ORDERS · Ahasanul] Data hooks for the Orders page and the inbox's Create order.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { useWorkspaceId } from "@/lib/orbit-context";

import {
  createOrderFn,
  editOrderFn,
  getOrderDraftFn,
  getOrderFn,
  listOrderChannelsFn,
  listOrderProductsFn,
  listOrdersFn,
  listOrderTemplatesFn,
  saveOrderTemplateFn,
  setOrderStatusFn,
} from "./orders.functions";
import type { OrderItem, OrderLanguage, OrderStatus, OrderTemplate } from "./types";

export type OrderFormValues = {
  customer_name: string;
  phone: string;
  address: string;
  notes: string;
  items: OrderItem[];
  delivery_charge: number;
  language: OrderLanguage;
  notify_customer: boolean;
};

export type OrderListFilters = {
  search?: string;
  status?: string;
  integrationId?: string;
  from?: string;
  to?: string;
};

const ROOT = "orders";

export function useOrders(filters: OrderListFilters) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listOrdersFn);
  return useQuery({
    queryKey: [ROOT, "list", workspaceId, filters],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, ...filters } }),
    enabled: !!workspaceId,
  });
}

export function useOrderChannels() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listOrderChannelsFn);
  return useQuery({
    queryKey: [ROOT, "channels", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useOrder(orderId: string | null) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getOrderFn);
  return useQuery({
    queryKey: [ROOT, "one", workspaceId, orderId],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, orderId: orderId! } }),
    enabled: !!workspaceId && !!orderId,
  });
}

export function useOrderDraft(conversationId: string | null) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(getOrderDraftFn);
  return useQuery({
    queryKey: [ROOT, "draft", workspaceId, conversationId],
    queryFn: () => fn({ data: { workspaceId: workspaceId!, conversationId: conversationId! } }),
    enabled: !!workspaceId && !!conversationId,
    retry: false,
  });
}

export function useOrderProducts(enabled: boolean) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listOrderProductsFn);
  return useQuery({
    queryKey: [ROOT, "products", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId && enabled,
  });
}

export function useOrderTemplates() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listOrderTemplatesFn);
  return useQuery({
    queryKey: [ROOT, "templates", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

function useRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: [ROOT] });
    // The status message lands in the chat too.
    void qc.invalidateQueries({ queryKey: ["inbox-threads"] });
  };
}

export function useCreateOrder() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(createOrderFn);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (v: OrderFormValues & { conversation_id: string | null }) =>
      fn({ data: { workspaceId: workspaceId!, ...v } }),
    onSettled: refresh,
  });
}

export function useEditOrder() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(editOrderFn);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (v: OrderFormValues & { orderId: string }) =>
      fn({ data: { workspaceId: workspaceId!, ...v } }),
    onSettled: refresh,
  });
}

export function useSetOrderStatus() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(setOrderStatusFn);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (v: { orderId: string; status: OrderStatus }) =>
      fn({ data: { workspaceId: workspaceId!, ...v } }),
    onSettled: refresh,
  });
}

export function useSaveOrderTemplate() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(saveOrderTemplateFn);
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (t: OrderTemplate) => fn({ data: { workspaceId: workspaceId!, ...t } }),
    onSettled: refresh,
  });
}
