/**
 * Server-only module for extracting dynamic catalog (products and services) context
 * and injecting it into AI agent conversation turns.
 */
import { orbitAdmin } from "@/integrations/orbit/client.server";
import type { CatalogItem } from "./inventory.types";

export async function getCatalogContextForAi(
  workspaceId: string,
  userText?: string,
): Promise<string | null> {
  if (!workspaceId) return null;

  try {
    const { data: rows, error } = await orbitAdmin
      .from("catalog_items")
      .select("id, name, type, sku, description, status, price, compare_at_price, currency, pricing_type, track_stock, stock_quantity, unit, duration_minutes, service_type, deliverables, attributes, variants, tags, action_url")
      .eq("workspace_id", workspaceId)
      .eq("status", "active")
      .limit(30);

    if (error || !rows || rows.length === 0) {
      return null;
    }

    const items = rows as unknown as CatalogItem[];
    const textLower = (userText || "").toLowerCase().trim();

    // If user text is provided, rank/filter items that closely match keywords
    let relevantItems = items;
    if (textLower) {
      const matched = items.filter((item) => {
        const nameMatch = item.name.toLowerCase().includes(textLower) || textLower.includes(item.name.toLowerCase());
        const skuMatch = item.sku && textLower.includes(item.sku.toLowerCase());
        const tagMatch = (item.tags || []).some((t) => textLower.includes(t.toLowerCase()));
        const attrMatch = Object.entries(item.attributes || {}).some(
          ([k, v]) => textLower.includes(k.toLowerCase()) || textLower.includes(String(v).toLowerCase()),
        );
        return nameMatch || skuMatch || tagMatch || attrMatch;
      });

      // If specific items matched, focus on them. Otherwise provide general catalog (up to 15 items)
      if (matched.length > 0) {
        relevantItems = matched.slice(0, 10);
      } else {
        relevantItems = items.slice(0, 15);
      }
    } else {
      relevantItems = items.slice(0, 15);
    }

    if (relevantItems.length === 0) return null;

    const formattedList = relevantItems.map((item, idx) => {
      const isProduct = item.type === "product";
      const lines: string[] = [];
      lines.push(`[${idx + 1}] ${isProduct ? "Product" : "Service"}: ${item.name}${item.sku ? ` (Code/SKU: ${item.sku})` : ""}`);

      // Pricing
      let priceText = `${item.price.toLocaleString("en-US")} ${item.currency || "BDT"}`;
      if (item.pricing_type === "starting_from") priceText = `Starts at ${priceText}`;
      else if (item.pricing_type === "hourly") priceText = `${priceText} / hour`;
      if (item.compare_at_price && item.compare_at_price > item.price) {
        priceText += ` (Discounted from ${item.compare_at_price.toLocaleString("en-US")} ${item.currency || "BDT"})`;
      }
      lines.push(`   - Price: ${priceText}`);

      // Availability / Stock / Duration
      if (isProduct) {
        if (item.track_stock) {
          const inStock = item.stock_quantity > 0;
          lines.push(`   - Stock: ${inStock ? `In Stock (${item.stock_quantity} ${item.unit || "pcs"} available)` : "Out of Stock"}`);
        } else {
          lines.push(`   - Availability: In Stock`);
        }
      } else {
        if (item.duration_minutes) {
          lines.push(`   - Duration: ${item.duration_minutes} minutes`);
        }
        lines.push(`   - Location: ${item.service_type.replace("_", " ")}`);
        if (item.deliverables && item.deliverables.length > 0) {
          lines.push(`   - Included: ${item.deliverables.join(", ")}`);
        }
      }

      // Dynamic Specifications & Attributes
      const attrEntries = Object.entries(item.attributes || {});
      if (attrEntries.length > 0) {
        const attrStr = attrEntries.map(([k, v]) => `${k}: ${v}`).join(", ");
        lines.push(`   - Specifications: ${attrStr}`);
      }

      // Variants
      if (item.variants && item.variants.length > 0) {
        const variantStr = item.variants.map((v) => `${v.name} (${v.price} ${item.currency})`).join(", ");
        lines.push(`   - Options/Variants: ${variantStr}`);
      }

      if (item.description) {
        lines.push(`   - Details: ${item.description.slice(0, 200)}`);
      }

      if (item.action_url) {
        lines.push(`   - Direct Link: ${item.action_url}`);
      }

      return lines.join("\n");
    });

    return [
      "CURRENT INVENTORY & SERVICES CATALOG (Verified live data - always quote accurate prices and stock):",
      ...formattedList,
      "Guidelines: When the customer asks about pricing, availability, or specifications, quote the exact details from this catalog accurately.",
    ].join("\n\n");
  } catch (err) {
    console.warn("[inventory-ai] Could not fetch catalog context:", err);
    return null;
  }
}
