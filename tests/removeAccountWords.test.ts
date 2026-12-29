import { describe, expect, it } from "vitest";
import { removeBankWords } from "../src/features/settings/accountEdit";
import { paidWords } from "../src/features/splits/settledGroups";

describe("removing a bank account", () => {
  it("says entries count as Other unless moved, and that the opening balance leaves either way", () => {
    expect(removeBankWords("3 entries use Bank A.", false, "₱1,000.00")).toEqual({
      line: "3 entries use Bank A. Move them to another account first, or they count as Other.",
      note: "Either way, the ₱1,000.00 opening balance leaves your total.",
    });
  });

  it("speaks of one entry, and leaves the grey line out with no opening balance", () => {
    expect(removeBankWords("1 entry uses Bank A.", true, "")).toEqual({ line: "1 entry uses Bank A. Move it to another account first, or it counts as Other.", note: undefined });
  });
});

describe("what a settled row says was paid", () => {
  it("names each currency once", () => {
    expect(paidWords([{ amount: -10000, currency: "PHP" }, { amount: -5000, currency: "PHP" }, { amount: -2000, currency: "JPY" }])).toBe("₱150.00 and ¥2,000");
  });
});
