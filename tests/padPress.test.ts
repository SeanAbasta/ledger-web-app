import { describe, expect, it } from "vitest";
import { padPress, type PadKey } from "../src/ui/padPress";

const type = (keys: string, decimals = 2) => [...keys].reduce((v, k) => padPress(v, (k === "<" ? "del" : k) as PadKey, decimals), "");

describe("number keys", () => {
  it("builds an amount under the same rules as the text box", () => {
    expect(type("320")).toBe("320");
    expect(type("007")).toBe("7");
    expect(type(".5")).toBe("0.5");
    expect(type("1.234")).toBe("1.23");
    expect(type("1..2")).toBe("1.2");
    expect(type("12<")).toBe("1");
    expect(type("1.<<")).toBe("");
  });
  it("follows the currency's decimals and stops at ten digits", () => {
    expect(type("35.00", 0)).toBe("3500");
    expect(type("123456789012")).toBe("1234567890");
    expect(type("123456789012.5")).toBe("1234567890.5");
  });
});
