// [CHECKOUT · Ahasanul]
import { describe, expect, it } from "vitest";

import { normalize, pickProduct, type PickableProduct } from "../pick-product";

const products: PickableProduct[] = [
  { id: "w9", name: "ACI Smart Combination Wrench (9mm)", sku: "J107" },
  { id: "w19", name: "ACI Smart Combination Wrench (19mm)", sku: "J113" },
  { id: "w27", name: "ACI Smart Combination Wrench (27mm)", sku: "J116" },
  { id: "hm", name: "Riding Helmet", sku: "pc" },
  { id: "hms", name: "Riding Helmet Pro", sku: null },
];

describe("pickProduct", () => {
  it("finds the product the AI's answer names, in a Bangla sentence", () => {
    const answer =
      "জি, ACI Smart Combination Wrench (19mm), মূল্য ২৩৫ টাকা—অর্ডার করতে নিচের Order Now বাটনে ট্যাপ করুন।";
    expect(pickProduct([answer, "Ji ami order korbo"], products)).toBe("w19");
  });

  it("doesn't take 9mm for 19mm", () => {
    expect(pickProduct(["Combination Wrench (9mm) ache?"], products)).toBeNull();
    expect(pickProduct(["ACI Smart Combination Wrench (9mm) available"], products)).toBe("w9");
  });

  it("finds a product by its code", () => {
    expect(pickProduct(["Price: ৳235 | Product Code: J113 | Stock: 7 pcs"], products)).toBe("w19");
  });

  it("reads older messages when the newest names nothing", () => {
    expect(
      pickProduct(
        [
          "Order Now বাটনে চাপ দিন",
          "Ji ami order korbo",
          "ACI Smart Combination Wrench (27mm) ache",
        ],
        products,
      ),
    ).toBe("w27");
  });

  it("leaves it to the customer when a message names several", () => {
    const list =
      "ACI Smart Combination Wrench (9mm) ar ACI Smart Combination Wrench (19mm) dutoi ache";
    expect(pickProduct([list, "ACI Smart Combination Wrench (27mm)"], products)).toBeNull();
  });

  it("lets a code decide between several names", () => {
    const text =
      "ACI Smart Combination Wrench (9mm) ar ACI Smart Combination Wrench (19mm) ache. Code J113 nite chan?";
    expect(pickProduct([text], products)).toBe("w19");
  });

  it("takes the longer name that contains a shorter one", () => {
    expect(pickProduct(["Riding Helmet Pro ta nibo"], products)).toBe("hms");
    expect(pickProduct(["Riding Helmet ta nibo"], products)).toBe("hm");
  });

  it("ignores codes that are too short or plain words", () => {
    expect(pickProduct(["7 pc dorkar"], products)).toBeNull();
  });

  it("finds a product with a Bangla name", () => {
    const bangla = [{ id: "pj", name: "সুতির পাঞ্জাবি", sku: null }, ...products];
    expect(pickProduct(["জি, সুতির পাঞ্জাবি ৯৯০ টাকা"], bangla)).toBe("pj");
  });

  it("is null with no products or no messages", () => {
    expect(pickProduct(["Riding Helmet"], [])).toBeNull();
    expect(pickProduct([], products)).toBeNull();
  });
});

describe("normalize", () => {
  it("keeps words and numbers, Bangla digits as English", () => {
    expect(normalize("Wrench (19mm)")).toBe("wrench 19mm");
    expect(normalize("মূল্য ২৩৫ টাকা")).toBe("মূল্য 235 টাকা");
  });
});
