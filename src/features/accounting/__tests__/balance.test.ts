// [ACCOUNTING · Ahasanul] The OpenRouter balance: bought minus used.
import { describe, expect, it } from "vitest";

import { balanceUsd } from "../balance";

describe("balanceUsd", () => {
  it("is credits bought minus credits used", () => {
    expect(balanceUsd({ data: { total_credits: 40, total_usage: 26.115985204 } })).toBeCloseTo(
      13.884,
      3,
    );
  });

  it("never goes below zero", () => {
    expect(balanceUsd({ data: { total_credits: 10, total_usage: 10.5 } })).toBe(0);
  });

  it("is null when the answer is missing a number", () => {
    expect(balanceUsd({ data: { total_credits: 40 } })).toBeNull();
    expect(balanceUsd({ error: { message: "Missing Authentication header" } })).toBeNull();
    expect(balanceUsd(null)).toBeNull();
  });
});
