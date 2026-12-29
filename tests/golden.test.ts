// Works out Ledger's figures from sample-data.json with the app's own functions, as of 2026-12-26.
// JSON is imported rather than read with node:fs, so the type check passes without Node types.
import { expect, test } from "vitest";
import expected from "./fixtures/golden.json";
import sample from "./fixtures/sample-data.json";
import { accountBalances } from "../src/data/accounts";
import { owedSummary } from "../src/data/balances";
import { cardStatus } from "../src/data/cards";
import { comingUp } from "../src/data/comingUp";
import { validateBundle } from "../src/data/exportImport";
import { forecast } from "../src/data/forecast";
import { ledgerItems } from "../src/data/rules";
import { isCard } from "../src/data/schema";
import { accountsWhatIf, summarize } from "../src/data/summary";

test("the figures are the same as in V2.1.5", () => {
  const bundle = sample as any;
  expect(validateBundle(bundle)).toEqual([]);
  const f = bundle.files;
  const today = "2026-12-26";
  const base = "PHP";
  const entries = Object.keys(f).filter((k) => k.startsWith("months/")).flatMap((k) => f[k].entries);
  const rules = f["rules.json"].rules;
  const accounts = f["accounts.json"].accounts;
  const people = f["people.json"].people;
  const items = ledgerItems(entries, rules, "0000-01-01", today);
  const spent = (a: string, z: string) => summarize(ledgerItems(entries, rules, a, z), base, a, z, entries);
  const bank = accountBalances(accounts, items, base).totalBase;
  const owed = owedSummary(people, items, base);
  const up = comingUp({ today, base, entries, rules, accounts });
  const owing = accountsWhatIf(bank, owed.net, accounts.filter(isCard).map((c: never) => cardStatus(c, items, rules, today))).cards?.amount ?? 0;
  const bankBills = up.bills.reduce((n, b) => n + (b.kind === "pay" ? b.yours ?? 0 : 0), 0);
  const fc = forecast({ start: bank, today, base, entries, rules, owed: owed.net, accounts });
  const month = spent("2026-12-01", today);
  const actual = {
    bank, cardsOwed: owing, bankBills30Days: bankBills, owedToMe: owed.owedToMe, iOwe: owed.iOwe,
    people: Object.fromEntries(owed.people.map((p) => [p.person.name, p.base])),
    moneyLeft: bank - owing - bankBills - owed.iOwe,
    monthEnds: fc.months.map((m) => m.end), usualSpending: fc.avgVariable, usualSpendingLeftThisMonth: fc.months[0]!.variable,
    spentToday: spent(today, today).total, spentThisWeek: spent("2026-12-21", today).total, spentThisMonth: month.total,
    spentLastMonthSameDays: spent("2026-11-01", "2026-11-26").total,
    categories: Object.fromEntries(month.byCategory.map((c) => [c.category, c.amount])),
    spentDec20: spent("2026-12-20", "2026-12-20").total, spentDec14to20: spent("2026-12-14", "2026-12-20").total,
  };
  expect(actual).toEqual(expected);
});
