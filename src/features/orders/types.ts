// [ORDERS · Ahasanul] Order management: shared types, statuses, the default
// customer messages and how a message is filled in. No server code here.

/** A new order starts Confirmed; "pending" is only for orders made before this feature. */
export const ORDER_STATUSES = ["confirmed", "paid", "shipped", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABEL: Record<string, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  paid: "Paid",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const ORDER_LANGUAGES = ["bn", "en"] as const;
export type OrderLanguage = (typeof ORDER_LANGUAGES)[number];
export const LANGUAGE_LABEL: Record<OrderLanguage, string> = { bn: "বাংলা", en: "English" };

export type OrderItem = {
  catalog_item_id: string | null;
  name: string;
  price: number;
  qty: number;
};

export type Order = {
  id: string;
  workspace_id: string;
  order_number: string;
  status: string;
  items: OrderItem[];
  total: number;
  delivery_charge: number;
  currency: string;
  customer_name: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  language: OrderLanguage;
  notify_customer: boolean;
  contact_id: string | null;
  conversation_id: string | null;
  integration_id: string | null;
  channel_name: string | null;
  channel_provider: string | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
};

export type OrderEvent = {
  id: string;
  kind: "created" | "status" | "message" | "edited";
  status: string | null;
  body: string | null;
  delivery: "sent" | "failed" | "skipped" | null;
  detail: string | null;
  actor_name: string | null;
  created_at: string;
};

export type OrderTemplate = {
  status: OrderStatus;
  body_bn: string;
  body_en: string;
  is_enabled: boolean;
};

/** Filled in from the conversation when an agent makes an order from the inbox. */
export type OrderDraft = {
  conversation_id: string;
  contact_id: string | null;
  integration_id: string | null;
  channel_name: string | null;
  channel_provider: string | null;
  customer_name: string;
  phone: string;
};

export type OrderProduct = {
  id: string;
  name: string;
  price: number;
  currency: string;
  unit: string | null;
};

export const MAX_ITEMS = 50;
export const MAX_TEMPLATE_LENGTH = 1000;

/** Words a template can use; each is replaced with the order's value. */
export const TEMPLATE_FIELDS = [
  { key: "{name}", label: "Customer name" },
  { key: "{order}", label: "Order number" },
  { key: "{total}", label: "Total" },
  { key: "{items}", label: "Items" },
] as const;

export const DEFAULT_TEMPLATES: Record<OrderStatus, { bn: string; en: string }> = {
  confirmed: {
    bn: "প্রিয় {name}, আপনার অর্ডার #{order} কনফার্ম হয়েছে। মোট: ৳{total}। ধন্যবাদ!",
    en: "Hi {name}, your order #{order} is confirmed. Total: ৳{total}. Thank you!",
  },
  paid: {
    bn: "প্রিয় {name}, অর্ডার #{order}-এর পেমেন্ট আমরা পেয়েছি। ধন্যবাদ!",
    en: "Hi {name}, we have received your payment for order #{order}. Thank you!",
  },
  shipped: {
    bn: "প্রিয় {name}, আপনার অর্ডার #{order} পাঠানো হয়েছে, শীঘ্রই পৌঁছে যাবে।",
    en: "Hi {name}, your order #{order} is on the way.",
  },
  delivered: {
    bn: "প্রিয় {name}, আপনার অর্ডার #{order} ডেলিভারি হয়েছে। আমাদের সাথে কেনাকাটার জন্য ধন্যবাদ!",
    en: "Hi {name}, your order #{order} has been delivered. Thank you for shopping with us!",
  },
  cancelled: {
    bn: "প্রিয় {name}, আপনার অর্ডার #{order} বাতিল করা হয়েছে। কোনো প্রশ্ন থাকলে আমাদের মেসেজ করুন।",
    en: "Hi {name}, your order #{order} has been cancelled. Message us if you have any questions.",
  },
};

/** The five templates, the workspace's own text where saved, defaults otherwise. */
export function withDefaults(saved: OrderTemplate[]): OrderTemplate[] {
  return ORDER_STATUSES.map((status) => {
    const own = saved.find((t) => t.status === status);
    return (
      own ?? {
        status,
        body_bn: DEFAULT_TEMPLATES[status].bn,
        body_en: DEFAULT_TEMPLATES[status].en,
        is_enabled: true,
      }
    );
  });
}

export function itemsTotal(items: OrderItem[]): number {
  return items.reduce((sum, i) => sum + i.price * i.qty, 0);
}

export function formatMoney(n: number): string {
  return Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** The message for an order: the template with its fields filled in. */
type MessageOrder = Pick<Order, "customer_name" | "order_number" | "total" | "items" | "language">;

/** The value of each template field for this order. */
export function fieldValues(order: MessageOrder): Record<TemplateField, string> {
  return {
    name: order.customer_name?.trim() || (order.language === "bn" ? "গ্রাহক" : "there"),
    order: order.order_number,
    total: formatMoney(order.total),
    items: order.items.map((i) => `${i.name} × ${i.qty}`).join(", "),
  };
}

export function renderTemplate(body: string, order: MessageOrder): string {
  const values = fieldValues(order);
  return TEMPLATE_KEYS.reduce((text, k) => text.replaceAll(`{${k}}`, values[k]), body).trim();
}

// ---------------------------------------------------------------------------
// Meta utility templates (messages after 24 hours). English only, one copy per
// Facebook Page. Meta's rules: fields as {{name}}, the text may not start or
// end with a field, and template names are lowercase letters, digits and _.

export type TemplateField = "name" | "order" | "total" | "items";
export const TEMPLATE_KEYS: TemplateField[] = ["name", "order", "total", "items"];

/** Sample values Meta reviews the template with. */
export const META_EXAMPLES: Record<TemplateField, string> = {
  name: "Rahim",
  order: "1024",
  total: "1,500",
  items: "Helmet × 2",
};

export type MetaTemplateDraft = { name: string; text: string; params: TemplateField[] };

/** Short, stable fingerprint of a text, so an edited text gets a new template name. */
function fingerprint(text: string): string {
  let h = 5381;
  for (const ch of text) h = ((h * 33) ^ ch.codePointAt(0)!) >>> 0;
  return h.toString(36).slice(0, 6);
}

/** Our English text as a Meta template, or the reason Meta wouldn't accept it. */
export function toMetaTemplate(
  status: OrderStatus,
  bodyEn: string,
): { ok: true; draft: MetaTemplateDraft } | { ok: false; error: string } {
  const text = bodyEn.trim();
  const unknown = [...text.matchAll(/\{([^{}]*)\}/g)]
    .map((m) => m[1])
    .filter((k) => !TEMPLATE_KEYS.includes(k as TemplateField));
  if (unknown.length) return { ok: false, error: `Unknown field {${unknown[0]}}.` };
  if (/^\{\w+\}/.test(text) || /\{\w+\}$/.test(text)) {
    return { ok: false, error: "Meta doesn't allow a field like {name} at the very start or end." };
  }
  const params = TEMPLATE_KEYS.filter((k) => text.includes(`{${k}}`));
  const metaText = TEMPLATE_KEYS.reduce((t, k) => t.replaceAll(`{${k}}`, `{{${k}}}`), text);
  return {
    ok: true,
    draft: { name: `orbit_order_${status}_${fingerprint(metaText)}`, text: metaText, params },
  };
}

/** A Meta template's text filled in for an order (what the customer reads). */
export function renderMetaText(text: string, values: Record<TemplateField, string>): string {
  return TEMPLATE_KEYS.reduce((t, k) => t.replaceAll(`{{${k}}}`, values[k]), text);
}

/** Where a page's template stands at Meta, as shown on the page. */
export type MetaTemplateRow = {
  integration_id: string;
  status: OrderStatus;
  meta_name: string;
  meta_status: string;
  reason: string | null;
  updated_at: string;
};

export type MetaPage = { id: string; name: string; templates: MetaTemplateRow[] };

/** A customer who writes only this has asked us to stop order messages. */
export const OPT_OUT_PATTERN =
  "^\\s*(stop|unsubscribe|বন্ধ|বন্ধ করুন|stop messages?|message (dio|diben) na)\\s*[.!।]*\\s*$";

/** How long after the customer's last message a channel still allows a normal message. */
export const REPLY_WINDOW_HOURS: Record<string, number | null> = {
  messenger: 24,
  instagram: 24,
  whatsapp: 24,
  tiktok: 48,
  webchat: null, // no limit: the widget shows whatever is saved
};
