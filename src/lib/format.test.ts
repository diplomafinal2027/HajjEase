import { describe, expect, it } from "vitest";

import { convertCurrencyMinor, formatMoney } from "./format";

describe("currency formatting", () => {
  it("converts minor units using the configured USD, INR, and SAR rates", () => {
    expect(convertCurrencyMinor(10_000, "USD", "INR")).toBe(920_100);
    expect(convertCurrencyMinor(10_000, "USD", "SAR")).toBe(37_500);
    expect(convertCurrencyMinor(37_500, "SAR", "INR")).toBe(920_100);
    expect(convertCurrencyMinor(920_100, "INR", "USD")).toBe(10_000);
    expect(convertCurrencyMinor(920_100, "INR", "SAR")).toBe(37_500);
  });

  it("formats INR using Indian number grouping by default", () => {
    expect(formatMoney(1_00_000)).toContain("₹");
    expect(formatMoney(1_00_00_000)).toContain("1,00,000");
  });

  it("rejects unsupported currencies instead of silently showing an incorrect equivalent", () => {
    expect(() => convertCurrencyMinor(100, "EUR", "INR")).toThrow(
      "Unsupported package currency: EUR",
    );
  });
});
