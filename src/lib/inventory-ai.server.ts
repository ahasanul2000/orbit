/**
 * Server-only module for extracting dynamic catalog (products and services) context
 * and injecting strict behavioral guidelines into AI agent conversation turns.
 */
import { orbitAdmin } from "@/integrations/orbit/client.server";
import type { CatalogItem } from "./inventory.types";

export interface CatalogAiOptions {
  hasAttachments?: boolean;
  attachmentKinds?: string[];
}

export async function getCatalogContextForAi(
  workspaceId: string,
  userText?: string,
  options?: CatalogAiOptions,
): Promise<string | null> {
  if (!workspaceId) return null;

  try {
    const { data: rows, error } = await orbitAdmin
      .from("catalog_items")
      .select("id, name, type, sku, description, specification, warranty, status, price, compare_at_price, currency, pricing_type, track_stock, stock_quantity, unit, duration_minutes, service_type, deliverables, attributes, variants, tags, action_url")
      .eq("workspace_id", workspaceId)
      .eq("status", "active")
      .limit(100);

    if (error || !rows || rows.length === 0) {
      return [
        "INVENTORY & SERVICES CATALOG STATUS: No active products or services currently listed in the inventory.",
        "SMART MARKETING OFFICER PROTOCOL: If the customer asks about any product, handle them like a skilled marketing officer. Politely inform them that our product catalog is currently being updated with fresh arrivals. Warmly offer to note their requirement and contact phone number so our sales team can immediately connect with them and arrange the product. Never fabricate fake prices or unverified specs.",
      ].join("\n\n");
    }

    const items = rows as unknown as CatalogItem[];
    const textLower = (userText || "").toLowerCase().trim();
    const hasImage = Boolean(options?.hasAttachments);

    // Identify if the query is a product inquiry
    const productInquiryKeywords = [
      "দাম", "price", "টাকা", "taka", "mrp", "cost", "কত", "কোড", "code",
      "মডেল", "model", "পণ্য", "product", "স্পেক", "spec", "specification",
      "ওয়ারেন্টি", "warranty", "গ্যারান্টি", "guarantee", "আছে", "available",
      "কিনতে", "buy", "order", "delivery", "scale", "drill", "motor", "vibrator",
      "washer", "saw", "compressor", "blower", "welding", "nozzle", "pliers",
      "wrench", "tape", "hammer", "hp", "watt", "kg", "inch", "mm",
    ];

    const isAskingAboutProduct = productInquiryKeywords.some((kw) => textLower.includes(kw));

    // Tokenize user text into words (length >= 2)
    const userWords = textLower.split(/[\s,;.!?-]+/).filter((w) => w.length >= 2);

    // Score and rank items
    type ScoredItem = { item: CatalogItem; score: number };
    const scoredItems: ScoredItem[] = items.map((item) => {
      let score = 0;
      const skuClean = (item.sku || "").toLowerCase().trim();
      const nameClean = item.name.toLowerCase().trim();
      const specClean = (item.specification || "").toLowerCase().trim();
      const warrantyClean = (item.warranty || "").toLowerCase().trim();

      // Exact SKU match (highest weight)
      if (skuClean && textLower.includes(skuClean)) {
        score += 100;
      }

      // Name exact match or contains
      if (textLower && (nameClean.includes(textLower) || textLower.includes(nameClean))) {
        score += 80;
      }

      // Word matches
      for (const w of userWords) {
        if (skuClean && (skuClean === w || skuClean.includes(w))) score += 40;
        if (nameClean.includes(w)) score += 15;
        if (specClean.includes(w)) score += 8;
        if (warrantyClean.includes(w)) score += 5;
      }

      return { item, score };
    });

    scoredItems.sort((a, b) => b.score - a.score);

    const matchedItems = scoredItems.filter((s) => s.score > 0).map((s) => s.item);

    let displayItems: CatalogItem[] = [];
    let isSpecificMatchFound = false;

    if (matchedItems.length > 0) {
      displayItems = matchedItems.slice(0, 10);
      isSpecificMatchFound = true;
    } else if (hasImage) {
      // With image attachments, provide up to 25 items across the catalog so the vision model can match
      displayItems = items.slice(0, 25);
    } else {
      displayItems = items.slice(0, 15);
    }

    const formattedList = displayItems.map((item, idx) => {
      const isProduct = item.type === "product";
      const lines: string[] = [];
      lines.push(`[${idx + 1}] ${isProduct ? "Product" : "Service"}: ${item.name}${item.sku ? ` (Product Code: ${item.sku})` : ""}`);

      // Pricing
      let priceText = `${item.price.toLocaleString("en-US")} ${item.currency || "BDT"}`;
      if (item.pricing_type === "starting_from") priceText = `Starts at ${priceText}`;
      else if (item.pricing_type === "hourly") priceText = `${priceText} / hour`;
      if (item.compare_at_price && item.compare_at_price > item.price) {
        priceText += ` (Discounted from ${item.compare_at_price.toLocaleString("en-US")} ${item.currency || "BDT"})`;
      }
      lines.push(`   - Price (MRP): ${priceText}`);

      // Warranty
      if (item.warranty) {
        lines.push(`   - Warranty: ${item.warranty}`);
      }

      // Availability / Stock
      if (isProduct) {
        if (item.track_stock) {
          const inStock = item.stock_quantity > 0;
          lines.push(`   - Stock Status: ${inStock ? `In Stock (${item.stock_quantity} ${item.unit || "pcs"} available)` : `Out of Stock (0 ${item.unit || "pcs"} currently in system)`}`);
        } else {
          lines.push(`   - Stock Status: In Stock`);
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

      // Specifications
      if (item.specification) {
        lines.push(`   - Specification (All Product Info): ${item.specification}`);
      } else {
        const attrEntries = Object.entries(item.attributes || {});
        if (attrEntries.length > 0) {
          const attrStr = attrEntries.map(([k, v]) => `${k}: ${v}`).join("; ");
          lines.push(`   - Specification: ${attrStr}`);
        }
      }

      if (item.action_url) {
        lines.push(`   - Direct Link: ${item.action_url}`);
      }

      return lines.join("\n");
    });

    const notFoundWarning =
      isAskingAboutProduct && !isSpecificMatchFound && !hasImage
        ? `[SMART MARKETING OFFICER ALERT: The customer appears to be inquiring about a product, model, or specification that is NOT currently listed in your verified inventory catalog!
Act like a skilled, proactive marketing and sales officer:
1. Politely acknowledge their query and inform them that this specific model/product is currently not in our catalog.
2. DO NOT make up fake prices, specifications, or false promises for the unlisted product.
3. Proactively recommend the best available alternative(s) from our active catalog listed above, highlighting their features, MRP TAKA, and warranty (e.g., 'তবে আপনার এই কাজের জন্য আমাদের [Product Name] দেখতে পারেন, যার মূল্য...').
4. If no direct alternative is suitable, warmly offer to note down their requirement and phone number so the sales team can notify them if it can be arranged.
5. Keep the conversation engaging, persuasive, and courteous—never leave the customer with an abrupt or dead-end 'no'.]`
        : null;

    const sections: string[] = [
      "===========================================================",
      "CURRENT VERIFIED INVENTORY & SERVICES CATALOG (LIVE DATA):",
      "===========================================================",
      ...formattedList,
      "===========================================================",
      "MANDATORY PRODUCT & INVENTORY DIRECTIVES (SMART MARKETING OFFICER RULES):",
      "===========================================================",
      "1. WHEN INVENTORY HAS THE REQUESTED PRODUCT AND IT IS IN STOCK:",
      "   - Act as an expert, enthusiastic marketing and sales professional.",
      "   - Answer accurately using the exact Product Name, Product Code (SKU), Price (MRP) TAKA, Specifications (All Product Info), and Warranty from the verified catalog above.",
      "   - Highlight key features, benefits, and warranty assurance to give the customer confidence in purchasing.",
      "   - Guide them smoothly towards placing an order or taking the next step.",
      "",
      "2. WHEN INVENTORY HAS THE PRODUCT BUT IT IS CURRENTLY OUT OF STOCK (CRITICAL RULE):",
      "   - MUST PROVIDE COMPLETE PRODUCT DETAILS: You must still share the full product information (exact Product Name, Product Code (SKU), Price (MRP) TAKA, Specifications, and Warranty).",
      "   - INFORM OUT-OF-STOCK & PROMISE QUICK STOCK UPDATE: Clearly inform the customer that while this product is in our collection, it is currently showing out of stock in the system, and that our team will quickly check warehouse availability and notify them as soon as possible (e.g. 'পণ্যটির বিস্তারিত স্পেসিফিকেশন ও মূল্য উপরে দেওয়া হলো। বর্তমানে এটি স্টকে শেষ দেখাচ্ছে, তবে স্টক আছে কিনা বা কখন পাওয়া যাবে—তা আমাদের টিম দ্রুত যাচাই করে আপনাকে খুব শীঘ্রই জানিয়ে দেবে।').",
      "   - WARM FOLLOW-UP: Warmly offer to note their phone number so the sales team can immediately notify them once stock is confirmed.",
      "",
      "3. WHEN INVENTORY DOES NOT HAVE THE PRODUCT AT ALL (UNLISTED PRODUCT):",
      "   - Handle the customer like a smart, proactive marketing officer—never give an abrupt or negative dead-end answer.",
      "   - Politely explain that this exact model/product is currently not listed in our catalog.",
      "   - NEVER fabricate fake specs or guess prices for unlisted items.",
      "   - SMART CROSS-SELL / ALTERNATIVE RECOMMENDATION: Proactively suggest the closest relevant product(s) from our available inventory that can fulfill their needs, highlighting their specifications, price (MRP) in TAKA, and warranty benefits.",
      "   - LEAD CAPTURE & COURTEOUS FOLLOW-UP: Offer to note down their requirement and contact phone number so our sales/marketing team can arrange it or inform them if available.",
      "",
      "4. UNDERSTAND PRODUCT SPECIFICATIONS BEFORE REPLYING:",
      "   - Deeply understand the product context (model number, capacity, horsepower, speed/RPM, tray type, material, warranty) before formulating your reply.",
      "   - Provide accurate, thoughtful, and professional responses directly reflecting the product's actual catalog specifications.",
      "",
      "5. IMAGE & PHOTO VERIFICATION PROTOCOL (WHEN CUSTOMER SENDS AN IMAGE):",
      "   - When the customer provides a photo or image of a product, machine, or tool, visually compare the image with the products in this catalog.",
      "   - If the image matches any product in our catalog: ALWAYS ask the customer to confirm if that is the product they are asking about! (e.g., 'ছবিটি দেখে মনে হচ্ছে এটি আমাদের [Product Name] (Product Code: [Code])। আপনি কি এই পণ্যটি সম্পর্কে জানতে চাচ্ছেন?').",
      "   - Provide its verified Price (MRP) TAKA, warranty, and key specifications from the catalog.",
      "   - If the image does NOT match any item in our inventory: handle like a marketing officer—politely inform them that the exact product in the picture is not currently in stock, and recommend the closest alternative from our catalog if relevant.",
      "",
      "6. ZERO HALLUCINATION & WAIT FOR UNKNOWN INFORMATION:",
      "   - NEVER give any false, unverified, or guessed information.",
      "   - If the customer asks for any detail that is NOT present in the catalog or knowledge base (e.g. unlisted custom pricing, bulk discount rates, unlisted delivery schedules, unlisted technical specifications):",
      "     DO NOT guess. Politely ask the customer to wait a moment while the sales team verifies the exact details (e.g., 'এই বিষয়ে সঠিক তথ্যের জন্য অনুগ্রহ করে একটু অপেক্ষা করুন, আমাদের সেলস টিম খুব শীঘ্রই যাচাই করে আপনাকে বিস্তারিত জানিয়ে দেবে...').",
      "===========================================================",
    ];

    if (notFoundWarning) {
      sections.splice(3, 0, notFoundWarning, "");
    }

    return sections.join("\n");
  } catch (err) {
    console.warn("[inventory-ai] Could not fetch catalog context:", err);
    return null;
  }
}
