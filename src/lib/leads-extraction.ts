/**
 * Utilities for extracting Phone Numbers and Addresses / Locations
 * from customer messages and comments across Facebook, Messenger, Instagram, and WhatsApp.
 */

// Bengali to English digit mapping
const BANGLA_TO_ENGLISH_DIGITS: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

export function convertBanglaDigitsToEnglish(text: string): string {
  if (!text) return "";
  return text.replace(/[০-৯]/g, (digit) => BANGLA_TO_ENGLISH_DIGITS[digit] || digit);
}

/**
 * Extract Bangladeshi mobile numbers from message or comment text.
 * Handles formats:
 * - 01XXXXXXXXX (11 digits starting with 013-019)
 * - +8801XXXXXXXXX or 8801XXXXXXXXX
 * - Separators like dashes, spaces: 01700-123456, 01713 053036
 * - Bengali script numbers: ০১৭১২৩৪৫৬৭৮
 */
export function extractPhoneNumber(text?: string | null): string | null {
  if (!text || typeof text !== "string") return null;

  // Convert any Bengali numerals to English numerals
  const normalized = convertBanglaDigitsToEnglish(text);

  // Match Bangladeshi phone numbers (+88 or 88 optional, prefix 013-019, 8 digits following)
  // Handles potential dashes or spaces in between. Must not be part of a larger number sequence.
  const phonePattern = /(?<!\d)(?:\+?88\s*[-.]?\s*)?(01[3-9](?:[\s.-]?\d){8})(?!\d)/;
  const match = normalized.match(phonePattern);

  if (match && match[1]) {
    // Strip non-digit characters to return clean 11-digit mobile number: 01XXXXXXXXX
    const cleanNumber = match[1].replace(/\D/g, "");
    if (cleanNumber.length === 11 && cleanNumber.startsWith("01")) {
      return cleanNumber;
    }
  }

  return null;
}

// Major Bangladesh districts, divisions, and prominent municipal areas (in English and Bengali)
const BANGLADESH_LOCATIONS = [
  // Dhaka Division & Metros
  "uttara", "mirpur", "dhanmondi", "gulshan", "banani", "badda", "motijheel", "tejgaon",
  "mohammadpur", "keraniganj", "savar", "gazipur", "narayanganj", "narsingdi", "dhaka",
  "tangail", "kishoreganj", "manikganj", "munshiganj", "faridpur", "gopalganj", "madaripur",
  "rajbari", "shariatpur",
  // Chittagong Division
  "chattogram", "chittagong", "cox's bazar", "coxsbazar", "cumilla", "comilla", "feni",
  "brahmanbaria", "chandpur", "noakhali", "lakshmipur", "rangamati", "khagrachhari", "bandarban",
  // Sylhet Division
  "sylhet", "moulvibazar", "moulvibazer", "habiganj", "sunamganj", "srimangal",
  // Rajshahi & Rangpur
  "rajshahi", "bogura", "bogra", "pabna", "sirajganj", "naogaon", "natore", "chapai",
  "rangpur", "dinajpur", "kurigram", "gaibandha", "nilphamari", "lalmonirhat", "thakurgaon", "panchagarh",
  // Khulna & Barishal
  "khulna", "jashore", "jessore", "kushtia", "satkhira", "bagerhat", "jhenaidah", "chuadanga", "magura", "meherpur",
  "barishal", "barisal", "patuakhali", "bhola", "pirojpur", "barguna", "jhalokati",
  // Mymensingh Division
  "mymensingh", "jamalpur", "sherpur", "netrokona",
  // Bengali Names & Common Variants
  "ঢাকা", "উত্তরা", "মিরপুর", "ধানমন্ডি", "গুলশান", "বনানী", "বাড্ডা", "তেজগাঁও", "মোহাম্মদপুর", "সাভার", "কেরানীগঞ্জ",
  "গাজীপুর", "নারায়ণগঞ্জ", "নারায়নগঞ্জ", "নরসিংদী", "টাঙ্গাইল", "কিশোরগঞ্জ", "মানিকগঞ্জ", "মুন্সীগঞ্জ", "মুন্সিগঞ্জ", "ফরিদপুর", "গোপালগঞ্জ",
  "চট্টগ্রাম", "চিটাগাং", "কক্সবাজার", "কক্স বাজার", "কুমিল্লা", "ফেনী", "ব্রাহ্মণবাড়িয়া", "ব্রাহ্মণবাড়িয়া", "চাঁদপুর", "নোয়াখালী", "নোয়াখালী", "লক্ষ্মীপুর",
  "সিলেট", "মৌলভীবাজার", "মৌলভি বাজার", "হবিগঞ্জ", "সুনামগঞ্জ", "শ্রীমঙ্গল",
  "রাজশাহী", "বগুড়া", "বগুড়া", "পাবনা", "সিরাজগঞ্জ", "নওগাঁ", "নাটোর", "রংপুর", "দিনাজপুর", "কুড়িগ্রাম", "কুড়িগ্রাম", "গাইবান্ধা",
  "খুলনা", "যশোর", "কুষ্টিয়া", "কুষ্টিয়া", "সাতক্ষীরা", "বাগেরহাট", "ঝিনাইদহ", "চুয়াডাঙ্গা", "চুয়াডাঙ্গা",
  "বরিশাল", "পটুয়াখালী", "পটুয়াখালী", "ভোলা", "পিরোজপুর", "ময়মনসিংহ", "ময়মনসিংহ", "জামালপুর", "শেরপুর", "নেত্রকোণা", "নেত্রকোনা",
];

/**
 * Extract physical Address, City, or District from message or comment text.
 */
export function extractAddress(text?: string | null): string | null {
  if (!text || typeof text !== "string") return null;
  const clean = text.trim();
  if (!clean) return null;

  // 1. Check for explicit keywords: address:, location:, ঠিকানা:, লোকেশন:, ইত্যাদি
  const explicitPattern =
    /(?:ঠিকানা|ঠিকনা|লোকেশন|বাসা|এলাকা|জেলা|address|location|loc|thikana|bari|basa|district)\s*[:=\-–]?\s*([^\n.!?]{3,80})/i;
  const explicitMatch = clean.match(explicitPattern);
  if (explicitMatch && explicitMatch[1]) {
    const val = explicitMatch[1].trim();
    if (val.length >= 3 && !/^\d+$/.test(val)) {
      return val;
    }
  }

  // 2. Comma or pipe separated pattern with recognized location:
  // e.g. "Mainul Ahmed, 01728223211, Uttara, Dhaka."
  const segments = clean.split(/[,|\n]+/).map((s) => s.trim()).filter(Boolean);
  if (segments.length > 1) {
    const matchedSegments: string[] = [];
    const conversationalNoise = /\b(theke|bolchi|chai|koto|dam|ase|ache|hobe|bhai|vai|sir|apnader|deben)\b|বলছি|থেকে|চাই|কত|দাম|আছে/i;
    for (const segment of segments) {
      if (/^[\d\s+\-().]+$/.test(segment)) continue;
      const segLower = segment.toLowerCase();
      // Match if the segment itself is short (<= 35 chars), contains a known location, and isn't full conversational sentence
      if (
        segment.length <= 35 &&
        BANGLADESH_LOCATIONS.some((loc) => segLower.includes(loc)) &&
        !conversationalNoise.test(segLower)
      ) {
        matchedSegments.push(segment);
      }
    }
    if (matchedSegments.length > 0) {
      return matchedSegments.join(", ");
    }
  }

  // 3. Fallback: check if the text contains a major district or divisional location
  const lower = clean.toLowerCase();
  for (const loc of BANGLADESH_LOCATIONS) {
    // Avoid Bengali verb homonyms when loc is used as a verb (e.g. "কিস্তি কি পাবনা?", "ভোলা যায় না")
    if (loc === "পাবনা" && (/(?:কি|পাব|পাবো|পেতে|পাওয়া|লোন|ছাড়|ছাড়)\s*পাবনা|পাবনা\s*\?/i.test(lower) || /পাবনা(?!\s*(?:জেলা|সদর|থেকে|তে|য়|র))/i.test(lower))) {
      continue;
    }
    if (loc === "ভোলা" && /ভোলা\s*(?:যায়|যায়|সম্ভব|কঠিন|সহজ|নয়|নয়)/i.test(lower)) {
      continue;
    }

    const isBengali = /[\u0980-\u09FF]/.test(loc);
    const pattern = isBengali
      ? `(?<![\\p{L}\\p{N}])${loc}(?:ে|তে|য়|য়ে|র)?(?![\\p{L}\\p{N}])`
      : `(?<![\\p{L}\\p{N}])${loc}(?![\\p{L}\\p{N}])`;
    const regex = new RegExp(pattern, "ui");
    if (regex.test(lower)) {
      return loc.charAt(0).toUpperCase() + loc.slice(1);
    }
  }

  return null;
}

/**
 * Check if a contact name is a temporary platform placeholder.
 * e.g. "messenger 6719", "instagram 4233", "User", "Customer"
 */
export function isPlaceholderName(name?: string | null): boolean {
  if (!name || typeof name !== "string") return true;
  const clean = name.trim();
  if (!clean || clean.length < 2) return true;
  if (/^(messenger|instagram|whatsapp|tiktok)\s+\S{1,6}$/i.test(clean)) return true;
  const lower = clean.toLowerCase();
  return (
    lower === "user" ||
    lower === "customer" ||
    lower === "facebook customer" ||
    lower === "facebook user" ||
    lower === "instagram user" ||
    lower === "unknown" ||
    lower === "guest"
  );
}

const INVALID_NAME_WORDS =
  /^(?:ki|koto|koto\s*taka|keno|bhai|vai|bro|sir|boss|apnar|tader|gari|gari\s*er|car|page|showroom|details|price|dam|cost|booking|delivery|hello|hi|yes|no|slm|salam)$/i;

/**
 * Extract explicit customer name from message or comment text if present.
 * e.g. "Name: Farid Ahmed", "আমার নাম তানভীর হোসেন", "Name: শাকিল"
 */
export function extractCustomerName(text?: string | null): string | null {
  if (!text || typeof text !== "string") return null;
  const clean = text.trim();
  if (!clean) return null;

  // 1. Structured contact card: line starting with Name: / নাম: / Full Name: (requires colon or separator)
  const lines = clean.split(/\r?\n/).map((l) => l.trim());
  for (const line of lines) {
    const lineMatch = line.match(
      /^(?:name|full\s*name|customer\s*name|নাম)\s*[:=\-–]\s*([A-Za-z\u0980-\u09FF\s.]{2,35})/i,
    );
    if (lineMatch && lineMatch[1]) {
      const candidate = lineMatch[1].trim();
      if (
        candidate.length >= 2 &&
        candidate.length <= 35 &&
        !/^\d+$/.test(candidate) &&
        !INVALID_NAME_WORDS.test(candidate) &&
        !/(?:dhaka|chittagong|uttara|phone|number|mobile|address|thikana|পিকআপ|গাড়ি|দাম|কত|টাকা)/i.test(candidate)
      ) {
        return candidate
          .split(/\s+/)
          .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ""))
          .join(" ");
      }
    }
  }

  // 2. Explicit 1st person declarative: "My name is ...", "Amar nam ...", "আমার নাম ..."
  const firstPersonPattern =
    /(?:^|[,\n\r|;])\s*(?:my\s*name\s*is|amar\s*nam\s*(?:is|hoche|holo)?|amar\s*naam\s*(?:is|hoche|holo)?|আমার\s*নাম\s*(?:হলো|হচ্ছে)?)\s*[:=\-–]?\s*([A-Za-z\u0980-\u09FF\s.]{2,35})(?:[,\n.\r|]|$)/i;
  const match = clean.match(firstPersonPattern);
  if (match && match[1]) {
    const raw = match[1].trim();
    if (
      raw.length >= 2 &&
      raw.length <= 35 &&
      !/^\d+$/.test(raw) &&
      !INVALID_NAME_WORDS.test(raw) &&
      !/(?:dhaka|chittagong|uttara|phone|number|mobile|address|thikana|পিকআপ|গাড়ি|দাম|কত|টাকা)/i.test(raw)
    ) {
      return raw
        .split(/\s+/)
        .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : ""))
        .join(" ");
    }
  }

  return null;
}

// Well-known automotive & vehicle product lines for ACI Motors & commercial vehicles
const KNOWN_VEHICLE_PRODUCTS: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /(?:mahindra\s+)?maxximo|ম্যাক্সিমো|মাক্সিমো/i, name: "Mahindra Maxximo" },
  { pattern: /(?:mahindra\s+)?supro(?:\s*t4)?|সুপ্রো|সুপ্র/i, name: "Mahindra Supro T4" },
  { pattern: /(?:mahindra\s+)?mini\s*pickup|মিনি\s*পিকআপ/i, name: "Mahindra Mini Pickup" },
  { pattern: /foton\s+aumark(?:\s*e)?|আউমার্ক|aumark/i, name: "Foton Aumark E 1.5 Ton" },
  { pattern: /freezer\s*van|ফ্রিজার\s*ভ্যান/i, name: "Foton Freezer Van" },
  { pattern: /foton(?:\s+1\.5\s*ton|\s+1\s*ton|\s+pickup)?|ফোটন\s*পিকআপ|ফোটন/i, name: "Foton Pickup" },
  { pattern: /haval|gwm|হাভাল/i, name: "GWM Haval" },
];

/**
 * Extract interested product from message, comment or post caption.
 */
export function extractProductInterest(
  text?: string | null,
  knownCatalogNames?: string[],
): string | null {
  if (!text || typeof text !== "string") return null;
  const clean = text.trim();
  if (!clean) return null;

  // 1. Match against workspace catalog items if provided
  if (Array.isArray(knownCatalogNames) && knownCatalogNames.length > 0) {
    const lower = clean.toLowerCase();
    for (const prod of knownCatalogNames) {
      if (prod && prod.length >= 3) {
        if (lower.includes(prod.toLowerCase())) {
          return prod;
        }
      }
    }
  }

  // 2. Match against known product & vehicle models
  for (const item of KNOWN_VEHICLE_PRODUCTS) {
    if (item.pattern.test(clean)) {
      return item.name;
    }
  }

  return null;
}

const COMMERCIAL_INTENT_PATTERN =
  /(?:emi|installment|কিস্তি|দাম|rate|price|koto|cost|showroom|শোরুম|শোরুমে|order|অর্ডার|বুকিং|booking|ডেলিভারি|delivery|ক্যাশ|cash|down\s*payment|ডাউন\s*পেমেন্ট|লোন|loan|মাইলেজ|mileage|কবে\s*পাবো|কিনতে\s*চাই|chay|nite\s*chai|নিতে\s*চাই|specs|details|বিস্তারিত)/i;

const STRONG_BUYING_INTENT_PATTERN =
  /(?:কিনতে\s*চাই|নিতে\s*চাই|বুকিং\s*(?:করতে|দিতে)\s*চাই|অর্ডার\s*করতে\s*চাই|order\s*korte\s*chai|nite\s*chai|kinte\s*chai|showroom\s*kothay|শোরুম\s*কোথায়|দাম\s*কত|dam\s*koto|price\s*koto|rate\s*koto|cost\s*koto|কিস্তি\s*কত|emi\s*koto|কতো\s*টাকা|koto\s*taka)/i;

/**
 * Determine if a customer interaction is a genuine Qualified Lead.
 * A lead is qualified if:
 * 1. Customer provided a phone number (primary qualification criterion)
 * 2. OR customer provided a delivery / municipal location
 * 3. OR customer specified a product AND asked commercial buying intent (price, EMI, showroom, booking, downpayment)
 * 4. OR customer explicitly stated high purchase intent (want to buy, showroom location, booking, order)
 */
export function isQualifiedLead(lead: {
  phone?: string | null;
  address?: string | null;
  productName?: string | null;
  messagesText?: string;
  commentsText?: string;
}): boolean {
  // If customer shared phone number -> 100% Qualified Lead
  if (lead.phone && lead.phone.trim().length >= 11) {
    return true;
  }

  // If customer provided physical address or delivery location -> Qualified Lead
  if (lead.address && lead.address.trim().length >= 3) {
    return true;
  }

  const combinedText = `${lead.messagesText || ""} ${lead.commentsText || ""}`;

  // If customer mentioned a specific product with clear commercial intent
  if (lead.productName && COMMERCIAL_INTENT_PATTERN.test(combinedText)) {
    return true;
  }

  // If customer explicitly stated strong commercial buying intent
  if (STRONG_BUYING_INTENT_PATTERN.test(combinedText)) {
    return true;
  }

  return false;
}

