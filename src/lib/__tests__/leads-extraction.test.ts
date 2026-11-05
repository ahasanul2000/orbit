import { describe, expect, it } from "vitest";
import {
  convertBanglaDigitsToEnglish,
  extractPhoneNumber,
  extractAddress,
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
    });

    it("returns null when no location is present", () => {
      expect(extractAddress("দাম কত")).toBeNull();
      expect(extractAddress("01712345678")).toBeNull();
    });
  });
});

