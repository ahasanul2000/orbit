/**
 * Server-only module for extracting dynamic catalog (products and services) context
 * and injecting strict behavioral guidelines into AI agent conversation turns.
 */
import { orbitAdmin } from "@/integrations/orbit/client.server";
import type { CatalogItem } from "./inventory.types";

export interface CatalogAiOptions {
  hasAttachments?: boolean;
  attachmentKinds?: string[];
  channelId?: string | null;
  channelName?: string | null;
}

function convertBengaliDigitsToAscii(str: string): string {
  const bnToEnMap: Record<string, string> = {
    "০": "0", "১": "1", "২": "2", "৩": "3", "৪": "4",
    "৫": "5", "৬": "6", "৭": "7", "৮": "8", "৯": "9",
  };
  return str.replace(/[০-৯]/g, (d) => bnToEnMap[d] || d);
}

const BENGALI_SYNONYMS: Record<string, string[]> = {
  // Weights & Scales
  "ওজন": ["weight", "scale", "kg"],
  "স্কেল": ["scale", "weight"],
  "পাল্লা": ["scale", "weight", "balance"],
  "মাপার": ["scale", "measure", "weight"],
  "মেশিন": ["machine", "scale", "drill", "motor", "pump"],
  "যন্ত্র": ["machine", "tool", "scale"],
  "কেজি": ["kg"],
  "গ্রাম": ["g", "gram"],
  "টন": ["ton"],

  // Agricultural & Machinery
  "মাড়াই": ["sheller", "thresher"],
  "মাড়াই": ["sheller", "thresher"],
  "ভুট্টা": ["corn", "maize", "sheller"],
  "চাপকাটার": ["chaff", "cutter"],
  "ঘাস": ["grass", "lawn", "cutter", "mower"],
  "কাটার": ["cutter", "saw"],
  "করাত": ["saw", "cutter"],
  "পাম্প": ["pump", "water"],
  "পানি": ["water", "pump"],
  "মোটর": ["motor", "pump"],
  "ড্রিল": ["drill"],
  "হাতুড়ি": ["hammer"],
  "হাতুড়ি": ["hammer"],
  "কম্প্রেসার": ["compressor"],
  "জেনারেটর": ["generator"],
  "গ্রাইন্ডার": ["grinder"],
  "স্প্রেয়ার": ["sprayer", "spray"],
  "স্প্রে": ["spray", "sprayer"],
  "ব্লোয়ার": ["blower"],
  "ব্লোয়ার": ["blower"],
  "ভাইব্রেটর": ["vibrator"],
  "ওয়েল্ডিং": ["welding"],
  "ওয়েল্ডার": ["welder", "welding"],
  "লেভেল": ["level"],
  "ওয়াশার": ["washer"],
  "ওয়াশ": ["washer"],
  "ট্যাপ": ["tape"],
  "প্লায়ার্স": ["pliers"],
  "রেঞ্জ": ["wrench"],
  "ব্যাটারি": ["battery"],
  "চার্জার": ["charger"],
};

export async function getCatalogContextForAi(
  workspaceId: string,
  userText?: string,
  options?: CatalogAiOptions,
): Promise<string | null> {
  if (!workspaceId) return null;

  try {
    const { data: rows, error } = await orbitAdmin
      .from("catalog_items")
      .select("id, name, type, sku, description, specification, warranty, status, price, compare_at_price, currency, pricing_type, track_stock, stock_quantity, unit, duration_minutes, service_type, deliverables, attributes, variants, tags, action_url, assigned_channels")
      .eq("workspace_id", workspaceId)
      .eq("status", "active")
      .limit(500);

    if (error || !rows || rows.length === 0) {
      return [
        "INVENTORY & SERVICES CATALOG STATUS: No active products or services currently listed in the inventory.",
        "SMART MARKETING OFFICER PROTOCOL: If the customer asks about any product, handle them like a skilled marketing officer. Politely inform them that our product catalog is currently being updated with fresh arrivals. Warmly offer to note their requirement and contact phone number so our sales team can immediately connect with them and arrange the product. Never fabricate fake prices or unverified specs.",
      ].join("\n\n");
    }

    let items = rows as unknown as CatalogItem[];

    // Channel-level isolation: If this turn is for a specific channel/page,
    // only include Common products (empty assigned_channels) or products explicitly assigned to this channel.
    if (options?.channelId) {
      const chId = options.channelId;
      items = items.filter((it) => {
        const assigned = it.assigned_channels;
        if (!assigned || !Array.isArray(assigned) || assigned.length === 0) {
          return true; // Common/global product available across all channels
        }
        return assigned.includes(chId);
      });
    }

    if (items.length === 0) {
      return [
        "INVENTORY & SERVICES CATALOG STATUS: No verified products or services currently assigned to this channel/page.",
        "SMART MARKETING OFFICER PROTOCOL: If the customer asks about any product, handle them like a skilled marketing officer. Politely inform them that this page's product collection is currently being updated with fresh arrivals. Warmly offer to note their requirement and contact phone number so our sales team can immediately connect with them. Never fabricate fake prices, cross-brand data, or unverified specs.",
      ].join("\n\n");
    }
    const normalizedUserText = convertBengaliDigitsToAscii(userText || "").toLowerCase().trim();
    const hasImage = Boolean(options?.hasAttachments);

    // Identify if the query is a product inquiry
    const productInquiryKeywords = [
      "দাম", "price", "টাকা", "taka", "mrp", "cost", "কত", "কোড", "code",
      "মডেল", "model", "পণ্য", "product", "স্পেক", "spec", "specification",
      "ওয়ারেন্টি", "warranty", "গ্যারান্টি", "guarantee", "আছে", "available",
      "কিনতে", "buy", "order", "delivery", "scale", "drill", "motor", "vibrator",
      "washer", "saw", "compressor", "blower", "welding", "nozzle", "pliers",
      "wrench", "tape", "hammer", "hp", "watt", "kg", "inch", "mm",
      "ওজন", "মাপার", "স্কেল", "পাল্লা", "মেশিন", "যন্ত্র",
    ];

    const isAskingAboutProduct = productInquiryKeywords.some((kw) => normalizedUserText.includes(kw));

    // Tokenize user text into words and expand with bilingual synonyms
    const rawWords = normalizedUserText.split(/[\s,;.!?-]+/).filter((w) => w.length >= 2);
    const searchTokens = new Set<string>(rawWords);
    for (const w of rawWords) {
      const syns = BENGALI_SYNONYMS[w];
      if (syns) {
        for (const s of syns) searchTokens.add(s);
      }
    }

    // Capture numeric specifications like '20kg', '30 kg', '200kg', '500w', '2hp'
    const numMatches = normalizedUserText.match(/\d+\s*(?:kg|কেজি|g|gram|গ্রাম|ton|টন|hp|watt|w|mm|inch)?/g) || [];
    for (const nm of numMatches) {
      searchTokens.add(nm.replace(/\s+/g, ""));
      searchTokens.add(nm);
    }

    const tokenList = Array.from(searchTokens);

    // Score and rank items
    type ScoredItem = { item: CatalogItem; score: number };
    const scoredItems: ScoredItem[] = items.map((item) => {
      let score = 0;
      const skuClean = (item.sku || "").toLowerCase().trim();
      const nameClean = item.name.toLowerCase().trim();
      const specClean = (item.specification || "").toLowerCase().trim();
      const warrantyClean = (item.warranty || "").toLowerCase().trim();

      // Exact SKU match (highest weight)
      if (skuClean && normalizedUserText.includes(skuClean)) {
        score += 100;
      }

      // Name exact match or contains
      if (normalizedUserText && (nameClean.includes(normalizedUserText) || normalizedUserText.includes(nameClean))) {
        score += 80;
      }

      // Word & token matches
      for (const t of tokenList) {
        if (skuClean && (skuClean === t || skuClean.includes(t))) score += 40;
        if (nameClean.includes(t)) score += 20;
        if (specClean.includes(t)) score += 10;
        if (warrantyClean.includes(t)) score += 5;
      }

      return { item, score };
    });

    scoredItems.sort((a, b) => b.score - a.score);

    const matchedItems = scoredItems.filter((s) => s.score > 0).map((s) => s.item);

    let displayItems: CatalogItem[] = [];
    let isSpecificMatchFound = false;

    if (matchedItems.length > 0) {
      isSpecificMatchFound = true;
      const matchedIds = new Set(matchedItems.map((m) => m.id));
      const remainingItems = items.filter((it) => !matchedIds.has(it.id));
      displayItems = [...matchedItems.slice(0, 25), ...remainingItems.slice(0, hasImage ? 75 : 15)];
    } else if (hasImage) {
      // With image attachments, provide up to 100 items across the catalog so the vision model can match
      displayItems = items.slice(0, 100);
    } else {
      displayItems = items.slice(0, 30);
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
        ? `[SMART MARKETING OFFICER ALERT: The customer appears to be inquiring about a product, model, or specification that is NOT currently listed in this channel's verified inventory catalog!
Act like a skilled, proactive marketing and sales officer:
1. CHANNEL & BRAND SPECIALIZATION: This page/channel specifically focuses on the verified catalog items listed above. If the customer asks about products from an unrelated brand or category (e.g. asking about pickups on a motorcycle page, or vice versa), politely inform them that this page specializes in our catalog offerings above and does not carry that item.
2. Politely acknowledge their query and confirm that this specific model/product is currently not in this page's catalog.
3. DO NOT make up fake prices, specifications, or false promises for unlisted products or out-of-channel brands.
4. PROACTIVE RELEVANT SUGGESTIONS: Warmly recommend the best available products from THIS page's verified catalog listed above, highlighting their key features, MRP TAKA, and warranty benefits (e.g., 'আমাদের এই পেজে মূলত [Category/Collection] রয়েছে। তবে আপনার সুবিধার জন্য আমাদের জনপ্রিয় [Product Name] দেখতে পারেন, যার মূল্য... আপনি কি এই বিষয়ে জানতে চান?').
5. If no direct alternative is suitable, warmly offer to note down their requirement and phone number so the sales team can connect if relevant.
6. Keep the conversation engaging, persuasive, and courteous—never leave the customer with an abrupt or dead-end 'no'.]`
        : null;

    let recentPostsSection = "";
    if (hasImage) {
      try {
        const { sql } = await import("@/lib/db.server");
        const postsRes = await sql(
          `SELECT p.caption, p.media_url, c.name AS product_name, c.sku, c.price, c.currency
           FROM public.social_posts p
           LEFT JOIN public.catalog_items c ON c.id = p.linked_product_id
           WHERE p.workspace_id = $1 AND (p.caption IS NOT NULL AND p.caption != '')
           ORDER BY p.posted_at DESC
           LIMIT 15;`,
          [workspaceId],
        );

        if (postsRes.rows.length > 0) {
          const postLines = postsRes.rows.map((r, idx) => {
            const prodPart = r.product_name
              ? ` -> Featured Catalog Product: "${r.product_name}" (SKU: ${r.sku || "N/A"}, Price: ${r.price} ${r.currency || "BDT"})`
              : " -> (General / Non-product post)";
            return `[Post ${idx + 1}] Caption: "${r.caption.slice(0, 160)}"${prodPart}`;
          });

          recentPostsSection = [
            "===========================================================",
            "PAGE'S RECENT SOCIAL MEDIA POSTS (FOR POST SCREENSHOT MATCHING):",
            "===========================================================",
            "If the customer shared a screenshot of a Facebook or Instagram post from this page, match it against these posts:",
            ...postLines,
            "===========================================================",
          ].join("\n");
        }
      } catch (postsErr) {
        console.warn("[inventory-ai] Could not fetch recent posts for vision matching:", postsErr);
      }
    }

    const visionPhotoNotice = hasImage
      ? `[VISION PROTOCOL - CUSTOMER SHARED A PHOTO OR SCREENSHOT IN INBOX:
- The customer has shared an image in the conversation.
- If it is a SCREENSHOT of a Facebook or Instagram post:
  1. Inspect the text, headline, and product image in the screenshot.
  2. Match it with the 'PAGE'S RECENT SOCIAL MEDIA POSTS' or verified catalog below.
  3. Recognize the product and confirm with the customer (e.g. 'স্ক্রিনশটটি দেখে বুঝতে পারছি আপনি আমাদের [Product Name]-এর পোস্টের বিষয়ে জানতে চাচ্ছেন...').
  4. Provide its exact verified Price (MRP) TAKA, warranty, and specifications from the catalog below.
- If it is a PHOTO of a physical product, machine, or tool:
  1. Examine the verified catalog items below.
  2. Confirm the matching product with the customer (e.g. 'ছবিটি দেখে মনে হচ্ছে এটি আমাদের [Product Name]...').
  3. Provide its exact verified Price (MRP) TAKA, warranty, and key specifications.
- Never claim that the product is unlisted if it matches any item or post in the verified data!]`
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
      "3. WHEN INVENTORY DOES NOT HAVE THE PRODUCT AT ALL (UNLISTED OR DIFFERENT CHANNEL'S ITEM):",
      "   - Handle the customer like a smart, proactive marketing officer—never give an abrupt or negative dead-end answer.",
      "   - BRAND & CHANNEL SPECIALIZATION: This page/channel only offers products from its verified catalog above. If asked about an unrelated brand or category (e.g. asking for pickups on a bike page, or vice versa), politely explain that this page is dedicated to our verified collection above and does not offer that product.",
      "   - NEVER fabricate fake specs or guess prices for unlisted items or out-of-channel brands.",
      "   - SMART CROSS-SELL / RELEVANT SUGGESTIONS: Proactively suggest the most popular, relevant product(s) from THIS page's available inventory above, highlighting their specifications, price (MRP) in TAKA, and warranty benefits.",
      "   - LEAD CAPTURE & COURTEOUS FOLLOW-UP: Offer to note down their requirement and contact phone number so our sales/marketing team can assist.",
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

    if (recentPostsSection) {
      sections.splice(0, 0, recentPostsSection, "");
    }

    if (visionPhotoNotice) {
      sections.splice(0, 0, visionPhotoNotice, "");
    }

    if (notFoundWarning) {
      sections.splice(recentPostsSection ? 4 : 3, 0, notFoundWarning, "");
    }

    return sections.join("\n");
  } catch (err) {
    console.warn("[inventory-ai] Could not fetch catalog context:", err);
    return null;
  }
}
