import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useWorkspaceId } from "@/lib/orbit-context";
import {
  adjustStock,
  bulkCreateCatalogItems,
  createCatalogCategory,
  createCatalogItem,
  deleteCatalogCategory,
  deleteCatalogItem,
  getCatalogItem,
  listCatalogCategories,
  listCatalogItems,
  rollbackCatalogImportBatch,
  updateCatalogItem,
  uploadAndParseCatalogFile,
  uploadCatalogMedia,
} from "@/lib/inventory.functions";
import type { CatalogCategoryInput, CatalogItem, CatalogItemInput, ParsedCatalogItem } from "@/lib/inventory.types";

export function useCatalogItems(filters: {
  type?: "all" | "product" | "service";
  status?: string;
  categoryId?: string;
  channelId?: string;
  search?: string;
} = {}) {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listCatalogItems);

  return useQuery({
    queryKey: ["catalog-items", workspaceId, filters],
    queryFn: () =>
      fn({
        data: {
          workspaceId: workspaceId!,
          type: filters.type || "all",
          status: filters.status,
          categoryId: filters.categoryId,
          channelId: filters.channelId,
          search: filters.search,
        },
      }),
    enabled: !!workspaceId,
  });
}

export function useCatalogItem(id?: string) {
  const fn = useServerFn(getCatalogItem);
  return useQuery({
    queryKey: ["catalog-item", id],
    queryFn: () => fn({ data: { id: id! } }),
    enabled: !!id,
  });
}

export function useCreateCatalogItem() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(createCatalogItem);

  return useMutation({
    mutationFn: (item: CatalogItemInput) =>
      fn({ data: { workspaceId: workspaceId!, item } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["catalog-items", workspaceId] });
    },
  });
}

export function useUpdateCatalogItem() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(updateCatalogItem);

  return useMutation({
    mutationFn: (payload: { id: string; item: Partial<CatalogItemInput> }) =>
      fn({ data: payload }),
    onSuccess: (updatedItem) => {
      if (updatedItem?.id) {
        qc.setQueriesData<CatalogItem[]>({ queryKey: ["catalog-items", workspaceId] }, (old) => {
          if (!old) return old;
          return old.map((item) =>
            item.id === updatedItem.id ? { ...item, ...updatedItem } : item,
          );
        });
      }
      qc.invalidateQueries({ queryKey: ["catalog-items", workspaceId] });
      qc.invalidateQueries({ queryKey: ["catalog-item"] });
    },
  });
}

export function useDeleteCatalogItem() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(deleteCatalogItem);

  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["catalog-items", workspaceId] });
    },
  });
}

export function useAdjustStock() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(adjustStock);

  return useMutation({
    mutationFn: (payload: { id: string; quantity: number }) => fn({ data: payload }),
    onMutate: async (newVal) => {
      await qc.cancelQueries({ queryKey: ["catalog-items", workspaceId] });
      const previousItems = qc.getQueryData<CatalogItem[]>(["catalog-items", workspaceId]);

      if (previousItems) {
        qc.setQueryData<CatalogItem[]>(
          ["catalog-items", workspaceId],
          previousItems.map((item) =>
            item.id === newVal.id ? { ...item, stock_quantity: newVal.quantity } : item,
          ),
        );
      }

      return { previousItems };
    },
    onError: (_err, _newVal, context) => {
      if (context?.previousItems) {
        qc.setQueryData(["catalog-items", workspaceId], context.previousItems);
      }
      toast.error("Failed to update stock");
    },
    onSuccess: (updatedRow) => {
      if (updatedRow?.id) {
        qc.setQueriesData<CatalogItem[]>({ queryKey: ["catalog-items", workspaceId] }, (old) => {
          if (!old) return old;
          return old.map((item) =>
            item.id === updatedRow.id ? { ...item, stock_quantity: updatedRow.stock_quantity } : item,
          );
        });
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["catalog-items", workspaceId] });
    },
  });
}

export function useUploadAndParseCatalogFile() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(uploadAndParseCatalogFile);

  return useMutation({
    mutationFn: (payload: { fileName: string; fileBase64: string }) =>
      fn({ data: { workspaceId: workspaceId!, ...payload } }),
  });
}

export function useBulkCreateCatalogItems() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(bulkCreateCatalogItems);

  return useMutation({
    mutationFn: (payload: ParsedCatalogItem[] | { items: ParsedCatalogItem[]; defaultAssignedChannels?: string[] }) => {
      const data = Array.isArray(payload)
        ? { workspaceId: workspaceId!, items: payload, defaultAssignedChannels: [] }
        : { workspaceId: workspaceId!, items: payload.items, defaultAssignedChannels: payload.defaultAssignedChannels || [] };
      return fn({ data });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["catalog-items", workspaceId] });
      qc.invalidateQueries({ queryKey: ["plan-snapshot", workspaceId] });
    },
  });
}

export function useUploadCatalogMedia() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(uploadCatalogMedia);

  return useMutation({
    mutationFn: (payload: { fileName: string; fileBase64: string }) =>
      fn({ data: { workspaceId: workspaceId!, ...payload } }),
  });
}

export function useRollbackCatalogImportBatch() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(rollbackCatalogImportBatch);

  return useMutation({
    mutationFn: (payload: { itemIds: string[] }) =>
      fn({ data: { workspaceId: workspaceId!, itemIds: payload.itemIds } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["catalog-items", workspaceId] });
      qc.invalidateQueries({ queryKey: ["plan-snapshot", workspaceId] });
    },
  });
}

// Category hooks
export function useCatalogCategories() {
  const workspaceId = useWorkspaceId();
  const fn = useServerFn(listCatalogCategories);

  return useQuery({
    queryKey: ["catalog-categories", workspaceId],
    queryFn: () => fn({ data: { workspaceId: workspaceId! } }),
    enabled: !!workspaceId,
  });
}

export function useCreateCatalogCategory() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(createCatalogCategory);

  return useMutation({
    mutationFn: (category: CatalogCategoryInput) =>
      fn({ data: { workspaceId: workspaceId!, category } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["catalog-categories", workspaceId] });
    },
  });
}

export function useDeleteCatalogCategory() {
  const workspaceId = useWorkspaceId();
  const qc = useQueryClient();
  const fn = useServerFn(deleteCatalogCategory);

  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["catalog-categories", workspaceId] });
    },
  });
}
