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
  // Bengali Names
  "ঢাকা", "উত্তরা", "মিরপুর", "ধানমন্ডি", "গুলশান", "বনানী", "বাড্ডা", "তেজগাঁও", "মোহাম্মদপুর", "সাভার", "কেরানীগঞ্জ",
  "গাজীপুর", "নারায়ণগঞ্জ", "নরসিংদী", "টাঙ্গাইল", "কিশোরগঞ্জ", "মানিকগঞ্জ", "মুন্সীগঞ্জ", "ফরিদপুর", "গোপালগঞ্জ",
  "চট্টগ্রাম", "কক্সবাজার", "কুমিল্লা", "ফেনী", "ব্রাহ্মণবাড়িয়া", "চাঁদপুর", "নোয়াখালী", "লক্ষ্মীপুর",
  "সিলেট", "মৌলভীবাজার", "হবিগঞ্জ", "সুনামগঞ্জ", "শ্রীমঙ্গল",
  "রাজশাহী", "বগুড়া", "পাবনা", "সিরাজগঞ্জ", "নওগাঁ", "নাটোর", "রংপুর", "দিনাজপুর", "কুড়িগ্রাম", "গাইবান্ধা",
  "খুলনা", "যশোর", "কুষ্টিয়া", "সাতক্ষীরা", "বাগেরহাট", "ঝিনাইদহ", "চুয়াডাঙ্গা",
  "বরিশাল", "পটুয়াখালী", "ভোলা", "পিরোজপুর", "ময়মনসিংহ", "জামালপুর", "শেরপুর", "নেত্রকোণা",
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
