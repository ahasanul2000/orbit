// [CHECKOUT · Ahasanul] Messenger order button + checkout page: shared types
// and rules. No server code here (the checkout page imports this too).

import type { OrderLanguage, OrderProduct } from "@/features/orders/types";

/** The Cancel button's postback; the webhook answers it. */
export const CANCEL_ORDER_PAYLOAD = "CANCEL_ORDER_FLOW";

/** How long an Order Now link works. */
export const CHECKOUT_LINK_HOURS = 48;

/** Most units of one product a customer can order on the form. */
export const MAX_QTY = 100;

/** What the chat shows for the customer's Cancel tap (also how a cancelled link is found). */
export const CANCEL_TAP_TEXT = "❌ Cancel (order button)";

export const BUTTON_TITLES = { order: "🛒 Order Now", cancel: "❌ Cancel" } as const;

export const CANCEL_REPLY: Record<OrderLanguage, string> = {
  bn: "আপনার অর্ডারটি বাতিল করা হয়েছে। যেকোনো প্রয়োজনে আমাদের জানাতে পারেন। 😊",
  en: "Your order has been cancelled. Let us know if you need anything. 😊",
};

/** Cancel tapped after the customer already ordered: the order stays, the team decides. */
export function alreadyOrderedReply(language: OrderLanguage, orderNumber: string): string {
  return language === "en"
    ? `Your order #${orderNumber} has already been placed. If you'd like to cancel it, just tell us here and our team will take care of it. 🙏`
    : `আপনার অর্ডার #${orderNumber} ইতিমধ্যে নেওয়া হয়েছে। বাতিল করতে চাইলে এখানে লিখে জানান, আমাদের প্রতিনিধি দেখে নেবেন। 🙏`;
}

/** The text above the two buttons. */
export function buttonText(
  language: OrderLanguage,
  product: Pick<OrderProduct, "name" | "price"> | null,
): string {
  const prompt =
    language === "en"
      ? "Tap Order Now to place your order 👇"
      : "অর্ডার করতে নিচের Order Now বাটনে চাপ দিন 👇";
  if (!product) return prompt;
  return `${product.name} — ৳${Number(product.price).toLocaleString("en-US")}\n${prompt}`;
}

/**
 * A Bangladesh mobile number as 01XXXXXXXXX, or null. Accepts +880 / 880,
 * spaces and dashes, and Bangla digits.
 */
export function normalizeBdPhone(input: string): string | null {
  const digits = input
    .replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6))
    .replace(/[\s\-().]/g, "")
    .replace(/^\+?880/, "0");
  return /^01[3-9]\d{8}$/.test(digits) ? digits : null;
}

export function isEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input);
}

/** Why a link can't take an order. */
export type LinkProblem = "invalid" | "expired" | "used" | "cancelled" | "closed";

/** What the checkout page shows. */
export type CheckoutView =
  | { ok: false; problem: LinkProblem; language: OrderLanguage }
  | {
      ok: true;
      language: OrderLanguage;
      businessName: string;
      customerName: string;
      phone: string;
      email: string;
      products: OrderProduct[];
      /** The product the button was sent for, if any. */
      productId: string | null;
      /** [SHOP · Ahasanul] The Page's public shop (/shop/<slug>), when it's on. */
      shopSlug: string | null;
    };

export type CheckoutForm = {
  token: string;
  customer_name: string;
  phone: string;
  address: string;
  email: string;
  items: { catalog_item_id: string; qty: number }[];
};

export type CheckoutResult =
  | { ok: true; orderNumber: string; total: number }
  | { ok: false; problem: LinkProblem; language: OrderLanguage };

/** Words on the checkout page, in the chat's language. */
export const CHECKOUT_TEXT: Record<OrderLanguage, Record<string, string>> = {
  bn: {
    title: "অর্ডার করুন",
    visitShop: "আমাদের শপ দেখুন", // [SHOP · Ahasanul]
    name: "আপনার নাম",
    phone: "মোবাইল নম্বর",
    phoneHint: "যেমন 01712345678",
    phoneBad: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)",
    address: "পূর্ণ ডেলিভারি ঠিকানা",
    email: "ইমেইল (ঐচ্ছিক)",
    emailBad: "সঠিক ইমেইল দিন, অথবা খালি রাখুন",
    product: "পণ্য",
    pick: "পণ্য বাছাই করুন",
    addProduct: "আরেকটি পণ্য যোগ করুন",
    qty: "পরিমাণ",
    total: "মোট",
    deliveryNote: "ডেলিভারি চার্জ থাকলে আমাদের প্রতিনিধি জানিয়ে দেবেন।",
    required: "এই ঘরটি পূরণ করুন",
    submit: "অর্ডার কনফার্ম করুন",
    sending: "পাঠানো হচ্ছে…",
    done: "ধন্যবাদ! আপনার অর্ডার গ্রহণ করা হয়েছে।",
    orderNo: "অর্ডার নম্বর",
    doneHint: "শীঘ্রই আমাদের প্রতিনিধি যোগাযোগ করবেন। এই পেজটি বন্ধ করে চ্যাটে ফিরে যান।",
    close: "বন্ধ করুন",
    noProducts: "এখন অর্ডার করার মতো কোনো পণ্য নেই। চ্যাটে আমাদের লিখুন।",
    error: "কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করুন।",
    invalid: "লিংকটি সঠিক নয়। চ্যাটে আমাদের আবার লিখুন।",
    expired: "লিংকটির মেয়াদ শেষ। চ্যাটে আমাদের আবার লিখুন।",
    used: "এই লিংক দিয়ে আগেই অর্ডার করা হয়েছে।",
    cancelled: "এই অর্ডারটি বাতিল করা হয়েছিল। চ্যাটে আমাদের আবার লিখুন।",
    closed: "এই পেজ থেকে এখন অর্ডার নেওয়া যাচ্ছে না। চ্যাটে আমাদের লিখুন।",
  },
  en: {
    title: "Place your order",
    visitShop: "Visit our shop", // [SHOP · Ahasanul]
    name: "Your name",
    phone: "Mobile number",
    phoneHint: "e.g. 01712345678",
    phoneBad: "Enter a valid mobile number (01XXXXXXXXX)",
    address: "Full delivery address",
    email: "Email (optional)",
    emailBad: "Enter a valid email, or leave it empty",
    product: "Product",
    pick: "Choose a product",
    addProduct: "Add another product",
    qty: "Quantity",
    total: "Total",
    deliveryNote: "If there is a delivery charge, our team will let you know.",
    required: "Please fill this in",
    submit: "Confirm order",
    sending: "Sending…",
    done: "Thank you! Your order has been received.",
    orderNo: "Order number",
    doneHint: "Our team will contact you soon. Close this page to go back to the chat.",
    close: "Close",
    noProducts: "There is nothing to order right now. Please message us in the chat.",
    error: "Something went wrong, please try again.",
    invalid: "This link isn't valid. Please message us again in the chat.",
    expired: "This link has expired. Please message us again in the chat.",
    used: "An order was already placed with this link.",
    cancelled: "This order was cancelled. Please message us again in the chat.",
    closed: "Orders can't be taken from this page right now. Please message us in the chat.",
  },
};
