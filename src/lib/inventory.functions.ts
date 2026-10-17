import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import {
  catalogCategoryInputSchema,
  catalogItemInputSchema,
  type CatalogCategory,
  type CatalogItem,
} from "./inventory.types";

export const listCatalogItems = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        type: z.enum(["all", "product", "service"]).optional().default("all"),
        status: z.string().optional(),
        categoryId: z.string().uuid().optional(),
        search: z.string().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    let query = context.orbit
      .from("catalog_items")
      .select(
        "*, catalog_categories(name)",
      )
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });

    if (data.type && data.type !== "all") {
      query = query.eq("type", data.type);
    }
    if (data.status) {
      query = query.eq("status", data.status);
    }
    if (data.categoryId) {
      query = query.eq("category_id", data.categoryId);
    }
    if (data.search?.trim()) {
      const term = `%${data.search.trim().replace(/[%_]/g, "")}%`;
      query = query.or(`name.ilike.${term},sku.ilike.${term},description.ilike.${term}`);
    }

    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);

    return ((rows ?? []) as Array<Record<string, unknown>>).map((r) => {
      const cat = r.catalog_categories as { name?: string } | null;
      return {
        ...r,
        category_name: cat?.name ?? null,
      } as unknown as CatalogItem;
    });
  });

export const getCatalogItem = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.orbit
      .from("catalog_items")
      .select("*, catalog_categories(name)")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);
    const cat = row.catalog_categories as { name?: string } | null;
    return {
      ...row,
      category_name: cat?.name ?? null,
    } as unknown as CatalogItem;
  });

export const createCatalogItem = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        item: catalogItemInputSchema,
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    // 1. Plan Limit Enforcement for Inventory Items
    const { sql } = await import("@/lib/db.server");
    const { rows: limitRows } = await sql<{ limit_inventory_items: number | null }>(
      `SELECT COALESCE(p.limit_inventory_items, 50) as limit_inventory_items
       FROM public.subscriptions s
       JOIN public.plans p ON p.id = s.plan_id
       WHERE s.workspace_id = $1
       LIMIT 1;`,
      [data.workspaceId]
    );

    const limit = limitRows[0]?.limit_inventory_items ?? 50;
    if (limit !== -1) {
      const { rows: countRows } = await sql<{ count: string }>(
        `SELECT COUNT(*) as count FROM public.catalog_items WHERE workspace_id = $1;`,
        [data.workspaceId]
      );
      const currentCount = parseInt(countRows[0]?.count || "0", 10);
      if (currentCount >= limit) {
        throw new Error(
          `Inventory limit reached (${currentCount}/${limit} items). Please upgrade your plan to add more inventory items.`
        );
      }
    }

    const payload = {
      ...data.item,
      workspace_id: data.workspaceId,
      action_url: data.item.action_url || null,
      sku: data.item.sku || null,
      description: data.item.description || null,
      compare_at_price: data.item.compare_at_price ?? null,
      cost_price: data.item.cost_price ?? null,
      category_id: data.item.category_id || null,
      updated_at: new Date().toISOString(),
    };

    const { data: row, error } = await context.orbit
      .from("catalog_items")
      .insert(payload as never)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row as unknown as CatalogItem;
  });

export const updateCatalogItem = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        id: z.string().uuid(),
        item: catalogItemInputSchema.partial(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const patch = {
      ...data.item,
      updated_at: new Date().toISOString(),
    };
    const { data: row, error } = await context.orbit
      .from("catalog_items")
      .update(patch as never)
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row as unknown as CatalogItem;
  });

export const deleteCatalogItem = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit.from("catalog_items").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const adjustStock = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        id: z.string().uuid(),
        quantity: z.number().int(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.orbit
      .from("catalog_items")
      .update({
        stock_quantity: data.quantity,
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id", data.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row as unknown as CatalogItem;
  });

// Category endpoints
export const listCatalogCategories = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ workspaceId: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.orbit
      .from("catalog_categories")
      .select("*")
      .eq("workspace_id", data.workspaceId)
      .order("name", { ascending: true });
    if (error) throw new Error(error.message);
    return (rows ?? []) as CatalogCategory[];
  });

export const createCatalogCategory = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        category: catalogCategoryInputSchema,
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.orbit
      .from("catalog_categories")
      .insert({
        ...data.category,
        workspace_id: data.workspaceId,
        updated_at: new Date().toISOString(),
      } as never)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return row as CatalogCategory;
  });

export const deleteCatalogCategory = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    const { error } = await context.orbit.from("catalog_categories").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
