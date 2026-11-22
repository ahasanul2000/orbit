import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireOrbitAuth } from "@/integrations/orbit/auth-middleware";
import { sql } from "@/lib/db.server";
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
        channelId: z.string().optional(),
        search: z.string().optional(),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId);
    const userId = context.userId; // [ROLE-FIX · Ahasanul] context has no user

    // Check membership to enforce helper user channel restrictions
    const { rows: memRows } = await sql<{ role: string; assigned_channels: string[] | null }>(
      `SELECT role, assigned_channels 
       FROM public.workspace_members 
       WHERE workspace_id = $1 AND user_id = $2 
       LIMIT 1`,
      [data.workspaceId, userId],
    );

    const mem = memRows[0];
    const isOwner = mem?.role === "owner";
    const userPermittedChannels =
      isOwner || !mem
        ? null
        : Array.isArray(mem.assigned_channels)
          ? mem.assigned_channels
          : [];

    let queryText = `
      SELECT 
        c.*, 
        cat.name as category_name
      FROM public.catalog_items c
      LEFT JOIN public.catalog_categories cat ON cat.id = c.category_id
      WHERE c.workspace_id = $1
    `;
    const params: unknown[] = [data.workspaceId];
    let paramIdx = 2;

    if (data.type && data.type !== "all") {
      queryText += ` AND c.type = $${paramIdx++}`;
      params.push(data.type);
    }

    if (data.status) {
      queryText += ` AND c.status = $${paramIdx++}`;
      params.push(data.status);
    }

    if (data.categoryId) {
      queryText += ` AND c.category_id = $${paramIdx++}`;
      params.push(data.categoryId);
    }

    if (data.search?.trim()) {
      const term = `%${data.search.trim().replace(/[%_]/g, "")}%`;
      queryText += ` AND (c.name ILIKE $${paramIdx} OR c.sku ILIKE $${paramIdx} OR c.description ILIKE $${paramIdx} OR c.specification ILIKE $${paramIdx} OR c.warranty ILIKE $${paramIdx})`;
      params.push(term);
      paramIdx++;
    }

    // Helper user permission guard:
    // Helper user can ONLY see Common items (assigned_channels is empty/null) OR items assigned to their permitted channels.
    if (userPermittedChannels !== null) {
      if (userPermittedChannels.length === 0) {
        queryText += ` AND (c.assigned_channels IS NULL OR c.assigned_channels = '[]'::jsonb OR c.assigned_channels = '{}'::jsonb)`;
      } else {
        queryText += ` AND (c.assigned_channels IS NULL OR c.assigned_channels = '[]'::jsonb OR c.assigned_channels = '{}'::jsonb OR c.assigned_channels ?| $${paramIdx++})`;
        params.push(userPermittedChannels);
      }
    }

    // Explicit channel filter
    if (data.channelId && data.channelId !== "all") {
      if (data.channelId === "common") {
        queryText += ` AND (c.assigned_channels IS NULL OR c.assigned_channels = '[]'::jsonb OR c.assigned_channels = '{}'::jsonb)`;
      } else {
        queryText += ` AND (c.assigned_channels ? $${paramIdx++})`;
        params.push(data.channelId);
      }
    }

    queryText += ` ORDER BY c.created_at DESC`;

    const { rows } = await sql(queryText, params);
    return (rows as unknown as CatalogItem[]);
  });

export const getCatalogItem = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("catalog_items", data.id);
    await access.requireAccess(context.userId, owner.workspaceId);
    const { data: row, error } = await context.orbit
      .from("catalog_items")
      .select("*, catalog_categories(name)")
      .eq("id", data.id)
      .single();
    if (error) throw new Error(error.message);

    const userId = context.userId; // [ROLE-FIX · Ahasanul] context has no user
    const { rows: memRows } = await sql<{ role: string; assigned_channels: string[] | null }>(
      `SELECT role, assigned_channels 
       FROM public.workspace_members 
       WHERE workspace_id = $1 AND user_id = $2 
       LIMIT 1`,
      [row.workspace_id, userId],
    );
    const mem = memRows[0];
    const isOwner = mem?.role === "owner";
    if (!isOwner && mem && Array.isArray(row.assigned_channels) && row.assigned_channels.length > 0) {
      const userPerms = Array.isArray(mem.assigned_channels) ? mem.assigned_channels : [];
      const hasAccess = row.assigned_channels.some((ch: string) => userPerms.includes(ch));
      if (!hasAccess) {
        throw new Error("You do not have permission to access this product.");
      }
    }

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
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "inventory");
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
      assigned_channels: Array.isArray(data.item.assigned_channels) ? data.item.assigned_channels : [],
      action_url: data.item.action_url || null,
      sku: data.item.sku || null,
      description: data.item.description || null,
      specification: data.item.specification || null,
      warranty: data.item.warranty || null,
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
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireCatalogItem(context.userId, data.id);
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

export const uploadAndParseCatalogFile = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        fileName: z.string().min(1),
        fileBase64: z.string().min(1),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "inventory");
    const { parseCatalogFile } = await import("@/lib/inventory-parser.server");
    const base64Clean = data.fileBase64.replace(/^data:.*?;base64,/, "");
    const buffer = Buffer.from(base64Clean, "base64");

    const items = await parseCatalogFile(buffer, data.fileName, data.workspaceId);
    return {
      items,
      total: items.length,
      fileName: data.fileName,
    };
  });

export const uploadCatalogMedia = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        fileName: z.string().min(1),
        fileBase64: z.string().min(1),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "inventory");

    const base64Clean = data.fileBase64.replace(/^data:.*?;base64,/, "");
    const buffer = Buffer.from(base64Clean, "base64");

    if (buffer.length > 10 * 1024 * 1024) {
      throw new Error("Image file size exceeds 10MB limit.");
    }

    const ext = (data.fileName.split(".").pop() || "jpg").toLowerCase();
    const allowed = ["jpg", "jpeg", "png", "webp", "gif"];
    if (!allowed.includes(ext)) {
      throw new Error("Invalid image format. Supported formats: JPG, PNG, WEBP, GIF.");
    }

    const safeName = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`;
    const filePath = `${data.workspaceId}/${safeName}`;

    const { orbitAdmin } = await import("@/integrations/orbit/client.server");
    const { error } = await orbitAdmin.storage.from("catalog-media").upload(filePath, buffer, {
      contentType: `image/${ext === "jpg" ? "jpeg" : ext}`,
      upsert: true,
    });
    if (error) throw new Error(error.message);

    const publicUrl = orbitAdmin.storage.from("catalog-media").getPublicUrl(filePath).data.publicUrl;
    return { url: publicUrl };
  });

export const bulkCreateCatalogItems = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        defaultAssignedChannels: z.array(z.string()).optional().default([]),
        items: z.array(
          z.object({
            sku: z.string().nullable().optional().default(""),
            name: z.string().min(1),
            price: z.number().min(0).default(0),
            specification: z.string().nullable().optional().default(""),
            warranty: z.string().nullable().optional().default(""),
            category_id: z.string().uuid().nullable().optional(),
            attributes: z.record(z.string(), z.string()).optional(),
            stock_quantity: z.number().int().optional().default(0),
            track_stock: z.boolean().optional().default(true),
            unit: z.string().optional().default("pcs"),
            assigned_channels: z.array(z.string()).optional(),
            media: z.array(z.string()).optional().default([]),
          }),
        ),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "inventory");
    if (data.items.length === 0) return { inserted: 0, updated: 0, total: 0, insertedIds: [] };

    // Existing items in workspace to detect updates vs new items
    const { rows: existingRows } = await sql<{ id: string; sku: string | null; name: string }>(
      `SELECT id, sku, name FROM public.catalog_items WHERE workspace_id = $1;`,
      [data.workspaceId],
    );

    const existingBySku = new Map<string, string>();
    const existingByName = new Map<string, string>();
    for (const r of existingRows) {
      if (r.sku) existingBySku.set(r.sku.trim().toLowerCase(), r.id);
      if (r.name) existingByName.set(r.name.trim().toLowerCase(), r.id);
    }

    const itemsToUpdate: Array<{ id: string; payload: Record<string, unknown> }> = [];
    const itemsToInsert: Array<Record<string, unknown>> = [];

    for (const item of data.items) {
      const skuClean = item.sku?.trim().toLowerCase();
      const nameClean = item.name.trim().toLowerCase();
      const existingId = (skuClean && existingBySku.get(skuClean)) || existingByName.get(nameClean);

      const attrs = item.attributes || {};
      if (item.warranty && !attrs["Warranty"]) {
        attrs["Warranty"] = item.warranty;
      }

      const assignedChannels =
        Array.isArray(item.assigned_channels) && item.assigned_channels.length > 0
          ? item.assigned_channels
          : data.defaultAssignedChannels || [];

      const itemPayload = {
        workspace_id: data.workspaceId,
        type: "product",
        name: item.name.trim(),
        sku: item.sku?.trim() || null,
        price: item.price ?? 0,
        currency: "BDT",
        specification: item.specification?.trim() || null,
        warranty: item.warranty?.trim() || null,
        description: item.specification?.trim() || null,
        category_id: item.category_id || null,
        status: "active",
        track_stock: item.track_stock ?? true,
        stock_quantity: item.stock_quantity ?? 0,
        unit: item.unit || "pcs",
        attributes: attrs,
        variants: [],
        deliverables: [],
        media: Array.isArray(item.media) ? item.media : [],
        tags: [],
        assigned_channels: assignedChannels,
        updated_at: new Date().toISOString(),
      };

      if (existingId) {
        itemsToUpdate.push({ id: existingId, payload: itemPayload });
      } else {
        itemsToInsert.push(itemPayload);
      }
    }

    // Plan limit check (only applies to net-new items)
    const { rows: limitRows } = await sql<{ limit_inventory_items: number | null }>(
      `SELECT COALESCE(p.limit_inventory_items, 50) as limit_inventory_items
       FROM public.subscriptions s
       JOIN public.plans p ON p.id = s.plan_id
       WHERE s.workspace_id = $1
       LIMIT 1;`,
      [data.workspaceId],
    );

    const limit = limitRows[0]?.limit_inventory_items ?? 50;
    if (limit !== -1 && itemsToInsert.length > 0) {
      const currentCount = existingRows.length;
      const available = Math.max(0, limit - currentCount);
      if (available <= 0) {
        throw new Error(
          `Inventory limit reached (${currentCount}/${limit} items). Please upgrade your plan to add more inventory items.`,
        );
      }
      if (itemsToInsert.length > available) {
        throw new Error(
          `Cannot add ${itemsToInsert.length} new items. Your plan has only ${available} remaining inventory slots (${currentCount}/${limit} used). Please upgrade your plan.`,
        );
      }
    }

    // Perform updates
    for (const update of itemsToUpdate) {
      await context.orbit
        .from("catalog_items")
        .update(update.payload as never)
        .eq("id", update.id);
    }

    // Perform inserts and return inserted IDs
    let insertedRows: Array<{ id: string }> = [];
    if (itemsToInsert.length > 0) {
      const { data: inserted, error } = await context.orbit
        .from("catalog_items")
        .insert(itemsToInsert as never)
        .select("id");
      if (error) throw new Error(error.message);
      insertedRows = (inserted as unknown as Array<{ id: string }>) || [];
    }

    return {
      inserted: itemsToInsert.length,
      updated: itemsToUpdate.length,
      total: data.items.length,
      insertedIds: insertedRows.map((r) => r.id),
      updatedIds: itemsToUpdate.map((u) => u.id),
    };
  });

export const rollbackCatalogImportBatch = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) =>
    z
      .object({
        workspaceId: z.string().uuid(),
        itemIds: z.array(z.string().uuid()),
      })
      .parse(i),
  )
  .handler(async ({ data, context }) => {
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "inventory");

    if (!data.itemIds || data.itemIds.length === 0) return { deleted: 0 };

    const { rowCount } = await sql(
      `DELETE FROM public.catalog_items 
       WHERE id = ANY($1::uuid[]) AND workspace_id = $2`,
      [data.itemIds, data.workspaceId],
    );

    return { deleted: rowCount ?? 0 };
  });

export const deleteCatalogItem = createServerFn({ method: "POST" })
  .middleware([requireOrbitAuth])
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireCatalogItem(context.userId, data.id);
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
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireCatalogItem(context.userId, data.id);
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
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId);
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
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    await access.requireAccess(context.userId, data.workspaceId, "inventory");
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
    // [ROLE-FIX · Ahasanul]
    const access = await import("@/features/users/access.server");
    const owner = await access.rowOwner("catalog_categories", data.id);
    await access.requireAccess(context.userId, owner.workspaceId, "inventory");
    const { error } = await context.orbit.from("catalog_categories").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
