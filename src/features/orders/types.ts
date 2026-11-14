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
export function renderTemplate(
  body: string,
  order: Pick<Order, "customer_name" | "order_number" | "total" | "items" | "language">,
): string {
  const name = order.customer_name?.trim() || (order.language === "bn" ? "গ্রাহক" : "there");
  const items = order.items.map((i) => `${i.name} × ${i.qty}`).join(", ");
  return body
    .replaceAll("{name}", name)
    .replaceAll("{order}", order.order_number)
    .replaceAll("{total}", formatMoney(order.total))
    .replaceAll("{items}", items)
    .trim();
}

/** How long after the customer's last message a channel still allows a normal message. */
export const REPLY_WINDOW_HOURS: Record<string, number | null> = {
  messenger: 24,
  instagram: 24,
  whatsapp: 24,
  tiktok: 48,
  webchat: null, // no limit: the widget shows whatever is saved
};
