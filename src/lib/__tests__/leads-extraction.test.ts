import { describe, expect, it } from "vitest";
import {
  convertBanglaDigitsToEnglish,
  extractPhoneNumber,
  extractAddress,
  isPlaceholderName,
  extractCustomerName,
  extractProductInterest,
  isQualifiedLead,
} from "../leads-extraction";

describe("leads-extraction", () => {
  describe("convertBanglaDigitsToEnglish", () => {
    it("converts Bengali digits to English digits", () => {
      expect(convertBanglaDigitsToEnglish("০১৭০৪১৮৮১০৩")).toBe("01704188103");
      expect(convertBanglaDigitsToEnglish("ফোন: ০১৭১৯-৭৩৪৫৫০")).toBe("ফোন: 01719-734550");
    });
  });

  describe("extractPhoneNumber", () => {
    it("extracts clean 11-digit numbers", () => {
      expect(extractPhoneNumber("01736375308")).toBe("01736375308");
      expect(extractPhoneNumber("Amar number 01759836980, please call")).toBe("01759836980");
    });

    it("handles +88 and 88 country codes", () => {
      expect(extractPhoneNumber("+8801812345678")).toBe("01812345678");
      expect(extractPhoneNumber("8801912345678")).toBe("01912345678");
    });

    it("handles spaces and dashes", () => {
      expect(extractPhoneNumber("01700-123456")).toBe("01700123456");
      expect(extractPhoneNumber("01713 053036")).toBe("01713053036");
    });

    it("extracts from Bengali numerals", () => {
      expect(extractPhoneNumber("আমার নাম্বার ০১৭১২৩৪৫৬৭৮ কল দেন")).toBe("01712345678");
    });

    it("extracts from real DB messages", () => {
      expect(extractPhoneNumber("Mainul Ahmed, 01728223211, Uttara, Dhaka.")).toBe("01728223211");
      expect(extractPhoneNumber("পুরাতন নাম্বার 01704188103\nনতুন নাম্বার 01719734550")).toBe("01704188103");
    });

    it("returns null when no valid phone number exists", () => {
      expect(extractPhoneNumber("dam koto bhai?")).toBeNull();
      expect(extractPhoneNumber("gari ta onek sundor")).toBeNull();
      expect(extractPhoneNumber("12345")).toBeNull();
      expect(extractPhoneNumber("Order ID 1001712345678")).toBeNull();
      expect(extractPhoneNumber("TXN990171234567899")).toBeNull();
    });
  });

  describe("extractAddress", () => {
    it("extracts from comma separated message", () => {
      expect(extractAddress("Mainul Ahmed, 01728223211, Uttara, Dhaka.")).toContain("Uttara");
    });

    it("extracts from explicit address keywords", () => {
      expect(extractAddress("ঠিকানা: মিরপুর ১০ ঢাকা")).toBe("মিরপুর ১০ ঢাকা");
      expect(extractAddress("Address: Agrabad, Chittagong")).toBe("Agrabad, Chittagong");
      expect(extractAddress("Location: Sylhet Sadar")).toBe("Sylhet Sadar");
    });

    it("extracts recognized district name", () => {
      expect(extractAddress("Ami Sylhet theke bolchi, gari nite chai")).toBe("Sylhet");
      expect(extractAddress("গাড়িটি কি রাজশাহীতে পাওয়া যাবে?")).toBe("রাজশাহী");
      expect(extractAddress("গাড়ি কি চিটাগাং পাওয়া যাবে?")).toBe("চিটাগাং");
      expect(extractAddress("আমি ভোলা থেকে বলছি")).toBe("ভোলা");
      expect(extractAddress("আমার বাড়ি পাবনা জেলা")).toBe("পাবনা");
    });

    it("does not confuse Bengali verb homonyms with district locations", () => {
      expect(extractAddress("আমি কি কিস্তি পাবনা?")).toBeNull();
      expect(extractAddress("ছাড় কি পাবনা?")).toBeNull();
      expect(extractAddress("কথাটি কখনো ভোলা যায় না")).toBeNull();
    });

    it("returns null when no location is present", () => {
      expect(extractAddress("দাম কত")).toBeNull();
      expect(extractAddress("01712345678")).toBeNull();
    });
  });

  describe("isPlaceholderName", () => {
    it("identifies messenger/instagram placeholder IDs", () => {
      expect(isPlaceholderName("messenger 6719")).toBe(true);
      expect(isPlaceholderName("instagram 4233")).toBe(true);
      expect(isPlaceholderName("whatsapp 9988")).toBe(true);
      expect(isPlaceholderName("User")).toBe(true);
      expect(isPlaceholderName("Customer")).toBe(true);
      expect(isPlaceholderName("")).toBe(true);
      expect(isPlaceholderName(null)).toBe(true);
    });

    it("identifies genuine customer names", () => {
      expect(isPlaceholderName("Farid Ahmed")).toBe(false);
      expect(isPlaceholderName("তানভীর হোসেন")).toBe(false);
      expect(isPlaceholderName("Mohammad Ali")).toBe(false);
    });
  });

  describe("extractCustomerName", () => {
    it("extracts from Name: prefix", () => {
      expect(extractCustomerName("Name: Farid Ahmed\nPhone: 01820213436")).toBe("Farid Ahmed");
      expect(extractCustomerName("নাম: তানভীর হোসেন")).toBe("তানভীর হোসেন");
      expect(extractCustomerName("Amar nam Shakil")).toBe("Shakil");
    });

    it("returns null when no name pattern is present or for conversational questions", () => {
      expect(extractCustomerName("dam koto bhai?")).toBeNull();
      expect(extractCustomerName("01820213436")).toBeNull();
      expect(extractCustomerName("apnar name ki?")).toBeNull();
      expect(extractCustomerName("gari tar name ki bhai")).toBeNull();
      expect(extractCustomerName("showroom er name ki")).toBeNull();
      expect(extractCustomerName("username check koren")).toBeNull();
    });
  });

  describe("extractProductInterest", () => {
    it("extracts known vehicle models from text", () => {
      expect(extractProductInterest("Mahindra Supro T4 er price koto?")).toBe("Mahindra Supro T4");
      expect(extractProductInterest("ম্যাক্সিমো পিকআপ কিনতে চাই")).toBe("Mahindra Maxximo");
      expect(extractProductInterest("Mini pickup ache?")).toBe("Mahindra Mini Pickup");
      expect(extractProductInterest("Foton Aumark gari lagbe")).toBe("Foton Aumark E 1.5 Ton");
    });

    it("matches against custom workspace catalog names", () => {
      expect(extractProductInterest("I need Ultra Truck 500", ["Ultra Truck 500", "City Van"])).toBe("Ultra Truck 500");
    });

    it("returns null when no product is mentioned", () => {
      expect(extractProductInterest("Hello, can you help me?")).toBeNull();
    });
  });

  describe("isQualifiedLead", () => {
    it("qualifies when phone number is provided", () => {
      expect(isQualifiedLead({ phone: "01820213436" })).toBe(true);
    });

    it("qualifies when address is provided", () => {
      expect(isQualifiedLead({ address: "Muradpur, Chittagong" })).toBe(true);
    });

    it("qualifies when product is specified with commercial intent", () => {
      expect(
        isQualifiedLead({
          productName: "Mahindra Supro T4",
          messagesText: "Gari er kisti koto taka ashbe?",
        }),
      ).toBe(true);
    });

    it("qualifies direct pricing inquiries even without explicit product match", () => {
      expect(
        isQualifiedLead({
          messagesText: "bhai gari er dam koto?",
        }),
      ).toBe(true);
      expect(
        isQualifiedLead({
          commentsText: "দাম কত ভাই?",
        }),
      ).toBe(true);
      expect(
        isQualifiedLead({
          messagesText: "Showroom kothay apnader?",
        }),
      ).toBe(true);
    });

    it("does not qualify a casual greeting without phone/address/product intent", () => {
      expect(
        isQualifiedLead({
          messagesText: "hi, kemon achen?",
        }),
      ).toBe(false);
      expect(
        isQualifiedLead({
          messagesText: "Good morning",
        }),
      ).toBe(false);
      expect(
        isQualifiedLead({
          commentsText: "Nice pic bro",
        }),
      ).toBe(false);
      expect(
        isQualifiedLead({
          commentsText: "ধন্যবাদ ভাই",
        }),
      ).toBe(false);
    });
  });
});

