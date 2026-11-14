import { describe, expect, it } from "vitest";
import { sanitizeSocialSenderName, extractNameFromReplyText } from "@/lib/comments.server";

describe("Social comments customer name resolution", () => {
  describe("sanitizeSocialSenderName", () => {
    it("accepts clean Bengali and English names", () => {
      expect(sanitizeSocialSenderName("Md Uzzal Uzzal")).toBe("Md Uzzal Uzzal");
      expect(sanitizeSocialSenderName("হাসান দেওয়ান")).toBe("হাসান দেওয়ান");
      expect(sanitizeSocialSenderName("JP SH AN TO")).toBe("JP SH AN TO");
      expect(sanitizeSocialSenderName("  Dipa Roy Dipa  ")).toBe("Dipa Roy Dipa");
    });

    it("rejects generic placeholders", () => {
      expect(sanitizeSocialSenderName("User")).toBeNull();
      expect(sanitizeSocialSenderName("Facebook User")).toBeNull();
      expect(sanitizeSocialSenderName("")).toBeNull();
      expect(sanitizeSocialSenderName(null)).toBeNull();
      expect(sanitizeSocialSenderName(undefined)).toBeNull();
      expect(sanitizeSocialSenderName("Sir")).toBeNull();
      expect(sanitizeSocialSenderName("স্যার")).toBeNull();
      expect(sanitizeSocialSenderName("a")).toBeNull();
    });
  });

  describe("extractNameFromReplyText", () => {
    it("extracts English and Bengali customer names before Sir / স্যার", () => {
      expect(
        extractNameFromReplyText("Mohammad Mijan স্যার, ধন্যবাদ ফোটন বাংলাদেশ - এ সি আই মটরস্‌ লিমিটেড-এর সাথে থাকার জন্য।")
      ).toBe("Mohammad Mijan");

      expect(
        extractNameFromReplyText("Jahangir Chowdhury Sir, Thank you for being with Mahindra Mini Pickup.")
      ).toBe("Jahangir Chowdhury");

      expect(
        extractNameFromReplyText("Dipa Roy Dipa Sir, Thank you for being with Foton Bangladesh.")
      ).toBe("Dipa Roy Dipa");

      expect(
        extractNameFromReplyText("Hasan Dewan স্যার, ফোটন রিসেইল গাড়ির সকল তথ্যের জন্য যোগাযোগ করুন।")
      ).toBe("Hasan Dewan");

      expect(
        extractNameFromReplyText("কাজী সাজ্জাদ হোসেন Sir, Thank you for being with us.")
      ).toBe("কাজী সাজ্জাদ হোসেন");
    });

    it("returns null for generic greetings without customer names", () => {
      expect(
        extractNameFromReplyText("Sir, Thank you for being with Foton Bangladesh - ACI Motors Ltd.")
      ).toBeNull();

      expect(
        extractNameFromReplyText("স্যার, ধন্যবাদ ফোটন বাংলাদেশ - এ সি আই মটরস্‌ লিমিটেড।")
      ).toBeNull();

      expect(
        extractNameFromReplyText("Dear Customer, welcome to Orbit Chatbot.")
      ).toBeNull();

      expect(extractNameFromReplyText("")).toBeNull();
      expect(extractNameFromReplyText(null)).toBeNull();
    });
  });
});

