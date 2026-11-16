// [CHECKOUT · Ahasanul] Does the customer's message say they want to order?
// A short, careful word list (Bangla, Banglish, English): a missed order is
// fine (the agent can send the button), a button nobody asked for is not.

const PATTERNS: RegExp[] = [
  // Bangla
  /অর্ডার\s*(করতে|করব|করবো|দিতে|দিব|দিবো|দেব|দেবো|কনফার্ম|চাই|করুন|করে\s*দিন)/,
  /(নিতে|কিনতে)\s*চাই/,
  /(আমি|আমার)\s.*(নিব|নেব|নিবো|নেবো|কিনব|কিনবো)/,
  // Banglish
  /\border\s*(korte|korbo|korb|dite|dibo|debo|dbo|confirm|chai|kori|koren|koro)\b/i,
  /\b(nite|kinte)\s*chai\b/i,
  /\b(ami|amr|amar)\b.*\b(nibo|nebo|kinbo)\b/i,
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
