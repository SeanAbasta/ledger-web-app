import { describe, expect, it } from "vitest";
import type { Line } from "../src/data/balances";
import { biggestIn, lineFigure, peopleTotals } from "../src/features/splits/totals";

const line = (amount: number, currency = "PHP"): Line => ({ id: `${amount}${currency}`, date: "2026-12-01", label: "x", amount, currency });

describe("peopleTotals", () => {
  it("keeps owed, owing and each currency apart", () => {
    const t = peopleTotals([[line(1000)], [line(-400)], [line(3000, "JPY")]], "PHP");
    expect(t.big).toEqual({ currency: "PHP", amount: 1000 });
    expect(t.lines).toEqual([{ currency: "JPY", amount: 3000 }, { currency: "PHP", amount: -400 }]);
  });
  it("leads with what I owe when nothing is owed to me in the base currency or elsewhere", () => {
    expect(peopleTotals([[line(-400)]], "PHP")).toEqual({ big: { currency: "PHP", amount: -400 }, lines: [] });
  });
  it("has no big figure when everyone is settled", () => {
    expect(peopleTotals([[line(5), line(-5)]], "PHP")).toEqual({ big: undefined, lines: [] });
  });
});

describe("biggestIn", () => {
  it("orders by the base-currency balance, either way round", () => {
    const rows = [{ n: "a", lines: [line(100)] }, { n: "b", lines: [line(-500)] }, { n: "c", lines: [line(9000, "JPY")] }];
    expect(biggestIn(rows, "PHP").map((r) => r.n)).toEqual(["b", "a", "c"]);
  });
});

describe("lineFigure", () => {
  it("signs a line against the balance it belongs to", () => {
    expect(lineFigure(1000, "PHP", false)).toBe("+₱10.00");
    expect(lineFigure(-1000, "PHP", false)).toBe("\u2212₱10.00");
    expect(lineFigure(-1000, "PHP", true)).toBe("₱10.00");
    expect(lineFigure(1000, "PHP", true)).toBe("\u2212₱10.00");
  });
});
