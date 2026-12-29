import { describe, expect, it } from "vitest";
import sample from "./fixtures/sample-data.json";
import { accountBalances } from "../src/data/accounts";
import { owedSummary } from "../src/data/balances";
import { cardStatus } from "../src/data/cards";
import { comingUp } from "../src/data/comingUp";
import { moneyLeft } from "../src/data/moneyLeft";
import { percentOf } from "../src/data/percent";
import { ledgerItems } from "../src/data/rules";
import { isCard } from "../src/data/schema";

const f = (sample as any).files;
const today = "2026-12-26";
const entries = Object.keys(f).filter((k) => k.startsWith("months/")).flatMap((k) => f[k].entries);
const rules = f["rules.json"].rules;
const accounts = f["accounts.json"].accounts;
const items = ledgerItems(entries, rules, "0000-01-01", today);

const sum = (bank?: number) =>
  moneyLeft({
    bank: bank ?? accountBalances(accounts, items, "PHP").totalBase,
    cards: accounts.filter(isCard).map((c: any) => ({ cardId: c.id, st: cardStatus(c, items, rules, today) })),
    soon: comingUp({ today, base: "PHP", entries, rules, accounts: accounts.filter((a: any) => !a.deleted) }),
    owed: owedSummary(f["people.json"].people, items, "PHP"),
  });

describe("money left", () => {
  it("takes bills, card spending and what I owe off the bank", () => {
    const m = sum();
    expect([m.bank, m.left, m.ifPaidBack]).toEqual([17928700, 11007600, 11352933]);
  });
  it("has rows that add up to the headline", () => {
    const m = sum();
    const rows = m.statements.reduce((a, s) => a + s.amount, 0) + m.notBilled + m.pays.reduce((a, p) => a + (p.yours ?? 0), 0) + m.iOwe;
    expect(rows).toBe(m.stillToPay);
    expect(m.bank - rows).toBe(m.left);
  });
  it("goes below zero when the bank cannot cover it", () => {
    expect(sum(5200000).left).toBe(-1721100);
  });
  it("rounds each share by itself", () => {
    expect([percentOf(1, 3), percentOf(2, 3), percentOf(5, 0)]).toEqual([33, 67, 0]);
  });
});
