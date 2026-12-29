import { describe, expect, it } from "vitest";
import type { Account } from "../src/data/schema";
import { nextTripRate, switchRate } from "../src/features/add/rateForCurrency";

const base = "PHP";
const account = (currency: string, rate: string | undefined, updatedAt = "2026-01-01"): Account => ({ id: currency + updatedAt, name: "Bank A", currency, openingBalance: 0, rate, updatedAt }) as Account;

describe("the rate after the currency changes", () => {
  it("never carries the old currency's rate over", () => {
    expect(switchRate({}, "JPY", "0.39", "SGD", { base })).toBe("");
    expect(switchRate({}, "JPY", "0.39", "PHP", { base })).toBe("");
  });

  it("takes the rate set on an account in the new currency, the newest one", () => {
    const accounts = [account("USD", "57", "2026-01-01"), account("USD", "58", "2026-02-01"), account("SGD", undefined)];
    expect(switchRate({}, "JPY", "0.39", "USD", { base, accounts })).toBe("58");
    expect(switchRate({}, "JPY", "0.39", "SGD", { base, accounts })).toBe("");
  });

  it("takes the trip's rate for the new currency, ahead of an account's", () => {
    expect(switchRate({}, "JPY", "0.39", "USD", { base, trip: { JPY: "0.39", USD: "58" }, accounts: [account("USD", "57")] })).toBe("58");
  });

  it("keeps an untouched rate exactly", () => {
    expect(switchRate({}, "JPY", "0.3910", "JPY", { base, trip: { JPY: "0.40" } })).toBe("0.3910");
  });

  it("brings back the saved or typed rate after switching away and back", () => {
    const kept: Record<string, string> = {};
    const known = { base, trip: { JPY: "0.40" } };
    expect(switchRate(kept, "JPY", "0.3910", "PHP", known)).toBe("");
    expect(switchRate(kept, "PHP", "", "USD", known)).toBe("");
    expect(switchRate(kept, "USD", "", "JPY", known)).toBe("0.3910");
  });

  it("gives the trip's currency the trip's rate", () => {
    expect(switchRate({}, "PHP", "", "JPY", { base, trip: { JPY: "0.39" } })).toBe("0.39");
  });
});

describe("the next new expense on a trip", () => {
  it("starts from the trip's rate, not one typed on the last expense", () => {
    expect(nextTripRate("JPY", base, { JPY: "0.39" }, "0.45")).toBe("0.39");
  });

  it("keeps a first rate the trip has just taken, and has none in the base currency", () => {
    expect(nextTripRate("USD", base, { JPY: "0.39" }, "58")).toBe("58");
    expect(nextTripRate("PHP", base, { JPY: "0.39" }, "")).toBe("");
  });
});
