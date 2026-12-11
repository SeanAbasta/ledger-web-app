import { describe, expect, it } from "vitest";
import { personLines, statementOf } from "../src/data/balances";
import { ledgerItems, type LedgerItem } from "../src/data/rules";
import type { Entry, Rule } from "../src/data/schema";
import { ulid } from "../src/data/ulid";

// Regression: after a full payment, an expense written down later with the same or an earlier date
// sorted above the payment, so the statement never saw a zero and showed the whole history again.
// Made-up data. `at` is when the line was written down.
const at = (day: string, time = "10:00") => `${day}T${time}:00.000Z`;
const item = (e: Partial<Entry> & { id: string; date: string; createdAt: string }): LedgerItem => ({
  type: "entry", date: e.date,
  entry: { kind: "expense", amount: 0, currency: "PHP", category: "Food", updatedAt: e.createdAt, ...e },
});
const shared = (id: string, date: string, share: number, createdAt = at(date), currency = "PHP") =>
  item({ id, date, createdAt, currency, amount: share * 2, split: { paidBy: "me", mode: "half", shares: [{ personId: "pat", amount: share }] } });
const paid = (id: string, date: string, amount: number, createdAt = at(date, "12:00"), currency = "PHP") =>
  item({ id, date, createdAt, currency, amount, kind: "settlement", personId: "pat", direction: "in" });
const view = (items: LedgerItem[]) => statementOf(personLines("pat", items), { settledOnly: true });
const ids = (items: LedgerItem[]) => view(items).lines.map((l) => l.id);

describe("a full payment stays settled when something is added afterwards", () => {
  const before = [shared("a", "2026-09-01", 500), shared("b", "2026-09-10", 300, at("2026-09-10", "09:00"))];
  const payment = paid("s", "2026-09-10", 800);

  it("an expense dated the day of the payment, written down after it, is the only thing left", () => {
    const items = [...before, payment, shared("late", "2026-09-10", 200, at("2026-09-10", "18:00")), shared("next", "2026-09-11", 100)];
    expect(ids(items)).toEqual(["late", "next"]);
    expect(view(items).earlier).toEqual({ PHP: 0 });
    expect(view(items).net).toEqual({ PHP: 300 });
  });

  it("the same for an expense dated before the payment but entered after it", () => {
    const items = [...before, payment, shared("forgot", "2026-09-05", 200, at("2026-09-12"))];
    expect(ids(items)).toEqual(["forgot"]);
    expect(view(items).net).toEqual({ PHP: 200 });
  });

  it("a later payment of what is left settles everything again", () => {
    const items = [...before, payment, shared("late", "2026-09-10", 200, at("2026-09-10", "18:00")), paid("s2", "2026-09-20", 200)];
    expect(ids(items)).toEqual([]);
    expect(view(items).net).toEqual({ PHP: 0 });
  });

  it("a part payment still keeps the unpaid lines in view, whatever is added later", () => {
    const items = [...before, paid("s", "2026-09-10", 300), shared("late", "2026-09-10", 200, at("2026-09-10", "18:00"))];
    expect(ids(items)).toEqual(["a", "b", "late", "s"]);
    expect(view(items).net).toEqual({ PHP: 700 });
  });

  it("two currencies: settling both stays settled after a late addition", () => {
    const items = [
      shared("p", "2026-09-01", 500), shared("u", "2026-09-02", 40, at("2026-09-02"), "USD"),
      paid("s1", "2026-09-10", 500), paid("s2", "2026-09-10", 40, at("2026-09-10", "12:01"), "USD"),
      shared("late", "2026-09-10", 200, at("2026-09-10", "18:00")),
    ];
    expect(ids(items)).toEqual(["late"]);
  });

  it("a plan set up after the payment, starting before it, does not undo the settling", () => {
    const rule: Rule = {
      id: ulid(Date.parse(at("2026-09-12"))), type: "recurring", kind: "expense", amount: 400, currency: "PHP", category: "Fun", note: "Streaming",
      frequency: "monthly", start: "2026-09-08", split: { paidBy: "me", mode: "half", shares: [{ personId: "pat", amount: 200 }] }, updatedAt: at("2026-09-12"),
    };
    const entries = [...before, payment].map((i) => (i as Extract<LedgerItem, { type: "entry" }>).entry);
    const items = ledgerItems(entries, [rule], "0000-01-01", "2026-09-30");
    const st = view(items);
    expect(st.lines.map((l) => l.date)).toEqual(["2026-09-08"]);
    expect(st.net).toEqual({ PHP: 200 });
  });
});
