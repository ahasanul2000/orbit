// [CHECKOUT · Ahasanul] Does the customer's message say they want to order?
// A short, careful word list (Bangla, Banglish, English): a missed order is
// fine (the agent can send the button), a button nobody asked for is not.

// How customers actually spell "order" (অর্ডার, অডার, অরডার; order, ordar, ordr, odar, ardar).
const BN_ORDER = "(?:অর্ডার|অর্ডর|অডার|অরডার|আর্ডার)";
// Not "oder": in Banglish that's "them" ("oder dibo" = "give them").
const EN_ORDER = "(?:order|ordar|ordr|odar|ardar)";

const PATTERNS: RegExp[] = [
  // Bangla
  new RegExp(
    `${BN_ORDER}\\s*(করতে|করব|করবো|দিতে|দিব|দিবো|দেব|দেবো|দিমু|কনফার্ম|চাই|করুন|করে\\s*দিন|ফর্ম|টেমপ্লেট|লিংক)`,
  ),
  /(নিতে|কিনতে)\s*চাই/,
  /(আমি|আমার)\s.*(নিব|নেব|নিবো|নেবো|নিমু|কিনব|কিনবো)/,
  // Banglish
  new RegExp(
    `\\b${EN_ORDER}\\s*(korte|korbo|korb|dite|dibo|debo|dbo|dimu|confirm|chai|kori|koren|koro|form|template|link)\\b`,
    "i",
  ),
  /\b(nite|kinte)\s*chai\b/i,
  /\b(ami|amr|amar)\b.*\b(nibo|nebo|nimu|kinbo)\b/i,
  // English
  /\b(i\s*(want|would\s*like|'d\s*like)\s*to\s*(order|buy|purchase))\b/i,
  /\b(place\s*(an|my|the)?\s*order|order\s*(please|now|it))\b/i,
  /\b(how\s*(can|do)\s*i\s*order)\b/i,
];

export function wantsToOrder(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 500) return false;
  return PATTERNS.some((p) => p.test(t));
}

/** Added to the AI's instructions on the turn the order button follows its reply. */
export const ORDER_BUTTON_PROMPT =
  'The customer wants to order. Right after your reply they get an "Order Now" button that ' +
  "opens a short order form. Answer their question briefly and tell them to tap Order Now. " +
  "Never say the order is placed, confirmed or registered; only the form does that.";
