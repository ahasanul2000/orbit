import { z } from "zod";

export type CatalogItemType = "product" | "service";
export type CatalogItemStatus = "active" | "inactive" | "draft" | "archived";
export type CatalogPricingType = "fixed" | "hourly" | "starting_from" | "custom";
export type ServiceLocationType = "on_site" | "workshop" | "online" | "remote";

export interface CatalogVariant {
  name: string;
  sku?: string;
  price: number;
  stock?: number;
}

export interface CatalogItem {
  id: string;
  workspace_id: string;
  category_id: string | null;
  category_name?: string | null;
  type: CatalogItemType;
  name: string;
  sku: string | null;
  description: string | null;
  specification: string | null;
  warranty: string | null;
  status: CatalogItemStatus;

  // Pricing
  price: number;
  compare_at_price: number | null;
  cost_price: number | null;
  currency: string;
  pricing_type: CatalogPricingType;

  // Product specific
  track_stock: boolean;
  stock_quantity: number;
  low_stock_alert: number | null;
  unit: string;

  // Service specific
  duration_minutes: number | null;
  service_type: ServiceLocationType;
  deliverables: string[];

  // Dynamic attributes & variants
  attributes: Record<string, string>;
  variants: CatalogVariant[];
  media: string[];
  tags: string[];
  action_url: string | null;
  assigned_channels?: string[];

  created_at: string;
  updated_at: string;
}

export interface ParsedCatalogItem {
  sku: string;
  name: string;
  price: number;
  specification: string;
  warranty: string;
  stock_quantity?: number;
  attributes?: Record<string, string>;
  category_id?: string | null;
  assigned_channels?: string[];
  media?: string[];
}

export interface CatalogCategory {
  id: string;
  workspace_id: string;
  name: string;
  slug: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export const catalogVariantSchema = z.object({
  name: z.string().min(1),
  sku: z.string().optional(),
  price: z.number().min(0),
  stock: z.number().int().min(0).optional(),
});

export const catalogItemInputSchema = z.object({
  category_id: z.string().uuid().nullable().optional(),
  type: z.enum(["product", "service"]).default("product"),
  name: z.string().min(1).max(200),
  sku: z.string().max(80).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  specification: z.string().max(10000).nullable().optional(),
  warranty: z.string().max(200).nullable().optional(),
  status: z.enum(["active", "inactive", "draft", "archived"]).default("active"),

  // Pricing
  price: z.coerce.number().min(0).default(0),
  compare_at_price: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : Number(val)),
    z.number().min(0).nullable().optional(),
  ),
  cost_price: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? null : Number(val)),
    z.number().min(0).nullable().optional(),
  ),
  currency: z.string().min(1).max(10).default("BDT"),
  pricing_type: z.enum(["fixed", "hourly", "starting_from", "custom"]).default("fixed"),

  // Product specific
  track_stock: z.boolean().default(true),
  stock_quantity: z.coerce.number().int().default(0),
  low_stock_alert: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? 5 : Number(val)),
    z.number().int().nullable().optional().default(5),
  ),
  unit: z.string().max(20).default("pcs"),

  // Service specific
  duration_minutes: z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? 60 : Number(val)),
    z.number().int().min(0).nullable().optional(),
  ),
  service_type: z.enum(["on_site", "workshop", "online", "remote"]).default("on_site"),
  deliverables: z.preprocess((val) => (Array.isArray(val) ? val : []), z.array(z.string()).default([])),

  // Dynamic attributes & variants
  attributes: z.preprocess(
    (val) => (val && typeof val === "object" && !Array.isArray(val) ? val : {}),
    z.record(z.string(), z.string()).default({}),
  ),
  variants: z.preprocess((val) => (Array.isArray(val) ? val : []), z.array(catalogVariantSchema).default([])),
  media: z.preprocess((val) => (Array.isArray(val) ? val : []), z.array(z.string()).default([])),
  tags: z.preprocess((val) => (Array.isArray(val) ? val : []), z.array(z.string()).default([])),
  assigned_channels: z.preprocess((val) => (Array.isArray(val) ? val : []), z.array(z.string()).default([])),
  action_url: z.preprocess((val) => {
    if (typeof val !== "string" || !val.trim()) return null;
    const trimmed = val.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  }, z.string().url().nullable().optional()),
});

export type CatalogItemInput = z.infer<typeof catalogItemInputSchema>;

export const catalogCategoryInputSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().max(120).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
});

export type CatalogCategoryInput = z.infer<typeof catalogCategoryInputSchema>;
