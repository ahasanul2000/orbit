// [SHOP · Ahasanul] Shop pages: shared types, words and small rules. No server
// code here (the public shop page imports this too).

import type { OrderLanguage } from "@/features/orders/types";

/** Most units of one product in one shop order. */
export const SHOP_MAX_QTY = 20;
/** Most different products in one shop order. */
export const SHOP_MAX_LINES = 30;
/** Shop orders one phone number can place per page per hour. */
export const SHOP_ORDERS_PER_HOUR = 3;
/** "Only N left" shows at or below this. */
export const LOW_STOCK = 5;

export const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/;

/** A link-friendly name: "ACI Marine (BD)" → "aci-marine-bd". */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return slug || "shop";
}

export type ShopProduct = {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  price: number;
  compareAt: number | null;
  unit: string | null;
  image: string | null;
  /** A fixed price above zero; otherwise the customer asks in Messenger. */
  orderable: boolean;
  inStock: boolean;
  /** Units left, when Inventory tracks this product's stock. */
  left: number | null;
};

export type ShopProblem = "notFound" | "closed" | "tooMany";

export type ShopView =
  | { ok: false; problem: ShopProblem }
  | {
      ok: true;
      pageName: string;
      /** Opens the page's Messenger chat. */
      messengerUrl: string | null;
      products: ShopProduct[];
    };

export type ShopForm = {
  slug: string;
  language: OrderLanguage;
  customer_name: string;
  phone: string;
  address: string;
  note: string;
  items: { catalog_item_id: string; qty: number }[];
};

export type ShopResult =
  | { ok: true; orderNumber: string; total: number }
  | { ok: false; problem: ShopProblem }
  | { ok: false; problem: "stock"; short: { name: string; left: number }[] };

/** Words on the shop page. */
export const SHOP_TEXT: Record<OrderLanguage, Record<string, string>> = {
  bn: {
    search: "পণ্য খুঁজুন",
    all: "সব",
    add: "কার্টে যোগ করুন",
    outOfStock: "স্টক নেই",
    onlyLeft: "মাত্র {n}টি বাকি",
    askPrice: "দাম জানতে মেসেজ করুন",
    message: "মেসেজ করুন",
    noProducts: "এখন কোনো পণ্য নেই। আমাদের মেসেজ করুন।",
    noMatch: "কিছু পাওয়া যায়নি।",
    items: "টি পণ্য",
    checkout: "অর্ডার করুন",
    back: "পণ্যে ফিরে যান",
    yourOrder: "আপনার অর্ডার",
    name: "আপনার নাম",
    phone: "মোবাইল নম্বর",
    phoneHint: "যেমন 01712345678",
    phoneBad: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)",
    address: "পূর্ণ ডেলিভারি ঠিকানা",
    note: "নোট (ঐচ্ছিক)",
    required: "এই ঘরটি পূরণ করুন",
    payment: "পেমেন্ট",
    cod: "ক্যাশ অন ডেলিভারি: পণ্য হাতে পেয়ে টাকা দিন",
    total: "মোট",
    deliveryNote: "ডেলিভারি চার্জ থাকলে আমাদের প্রতিনিধি জানিয়ে দেবেন।",
    submit: "অর্ডার কনফার্ম করুন",
    sending: "পাঠানো হচ্ছে…",
    done: "ধন্যবাদ! আপনার অর্ডার গ্রহণ করা হয়েছে।",
    orderNo: "অর্ডার নম্বর",
    doneHint: "শীঘ্রই আমাদের প্রতিনিধি ফোনে যোগাযোগ করবেন।",
    again: "আবার কেনাকাটা করুন",
    stock: "এগুলোর যথেষ্ট স্টক নেই, পরিমাণ ঠিক করে আবার চেষ্টা করুন:",
    left: "বাকি",
    error: "কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করুন।",
    notFound: "এই শপটি পাওয়া যায়নি।",
    closed: "এই শপ থেকে এখন অর্ডার নেওয়া হচ্ছে না।",
    tooMany: "এই নম্বর থেকে অনেকগুলো অর্ডার এসেছে। কিছুক্ষণ পরে চেষ্টা করুন বা আমাদের মেসেজ করুন।",
    // [SHOP · Ahasanul] The store look: banner, trust line, sorting, summary.
    welcome: "আমাদের শপে স্বাগতম",
    tagline: "পছন্দের পণ্য কার্টে নিন, ঘরে বসে অর্ডার করুন।",
    trustCod: "ক্যাশ অন ডেলিভারি",
    trustEasy: "এক মিনিটে অর্ডার",
    trustHelp: "মেসেঞ্জারে সাহায্য",
    products: "{n}টি পণ্য",
    sort: "সাজান",
    sortDefault: "প্রস্তাবিত",
    sortLow: "দাম: কম থেকে বেশি",
    sortHigh: "দাম: বেশি থেকে কম",
    off: "{n}% ছাড়",
    cart: "কার্ট",
    summary: "অর্ডার সারাংশ",
    subtotal: "পণ্যের দাম",
    delivery: "ডেলিভারি চার্জ",
    deliveryLater: "পরে জানানো হবে",
    details: "ডেলিভারির তথ্য",
    footer: "সব অর্ডার ক্যাশ অন ডেলিভারি। প্রশ্ন থাকলে মেসেঞ্জারে লিখুন।",
    filters: "ফিল্টার",
    category: "ক্যাটাগরি",
    price: "দাম",
    min: "সর্বনিম্ন",
    max: "সর্বোচ্চ",
    under: "৳{n} এর নিচে",
    between: "৳{a} – ৳{b}",
    over: "৳{n} এর বেশি",
    stockTitle: "স্টক",
    inStockOnly: "শুধু স্টকে আছে",
    onSale: "ছাড়ে আছে",
    clear: "সব মুছুন",
    show: "{n}টি পণ্য দেখুন",
  },
  en: {
    search: "Search products",
    all: "All",
    add: "Add to cart",
    outOfStock: "Out of stock",
    onlyLeft: "Only {n} left",
    askPrice: "Message us for the price",
    message: "Message us",
    noProducts: "There are no products right now. Please message us.",
    noMatch: "Nothing found.",
    items: "items",
    checkout: "Checkout",
    back: "Back to products",
    yourOrder: "Your order",
    name: "Your name",
    phone: "Mobile number",
    phoneHint: "e.g. 01712345678",
    phoneBad: "Enter a valid mobile number (01XXXXXXXXX)",
    address: "Full delivery address",
    note: "Note (optional)",
    required: "Please fill this in",
    payment: "Payment",
    cod: "Cash on Delivery: pay when you receive it",
    total: "Total",
    deliveryNote: "If there is a delivery charge, our team will let you know.",
    submit: "Confirm order",
    sending: "Sending…",
    done: "Thank you! Your order has been received.",
    orderNo: "Order number",
    doneHint: "Our team will call you soon.",
    again: "Keep shopping",
    stock: "Not enough stock for these. Change the quantity and try again:",
    left: "left",
    error: "Something went wrong, please try again.",
    notFound: "This shop wasn't found.",
    closed: "This shop isn't taking orders right now.",
    tooMany: "Too many orders from this number. Please try again later or message us.",
    // [SHOP · Ahasanul] The store look: banner, trust line, sorting, summary.
    welcome: "Welcome to our shop",
    tagline: "Add what you like to the cart and order from home.",
    trustCod: "Cash on Delivery",
    trustEasy: "Order in a minute",
    trustHelp: "Help on Messenger",
    products: "{n} products",
    sort: "Sort",
    sortDefault: "Recommended",
    sortLow: "Price: low to high",
    sortHigh: "Price: high to low",
    off: "{n}% off",
    cart: "Cart",
    summary: "Order summary",
    subtotal: "Products",
    delivery: "Delivery charge",
    deliveryLater: "We'll let you know",
    details: "Delivery details",
    footer: "Every order is Cash on Delivery. Questions? Write to us on Messenger.",
    filters: "Filters",
    category: "Category",
    price: "Price",
    min: "Min",
    max: "Max",
    under: "Under ৳{n}",
    between: "৳{a} – ৳{b}",
    over: "Over ৳{n}",
    stockTitle: "Availability",
    inStockOnly: "In stock only",
    onSale: "On sale",
    clear: "Clear all",
    show: "Show {n} products",
  },
};

/** One Facebook Page's shop, for the Shop page. */
export type ShopPage = {
  integrationId: string;
  name: string;
  connected: boolean;
  enabled: boolean;
  slug: string | null;
  /** The shop's phone number (01XXXXXXXXX); null until the owner adds one. */
  phone: string | null;
  products: number;
  inStock: number;
};
