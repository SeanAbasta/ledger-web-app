import { describe, expect, it } from "vitest";
import { personLines, statementOf } from "../src/data/balances";
import { LedgerStore } from "../src/data/db";
import { validateBundle } from "../src/data/exportImport";
import { addEntry, loadAllEntries } from "../src/data/months";
import { ledgerItems, type LedgerItem } from "../src/data/rules";
import type { Entry, Rule } from "../src/data/schema";
import { ulid } from "../src/data/ulid";
import { settlesOf } from "../src/features/splits/settle";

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

describe("a payment in full remembers what it paid off", () => {
  const a = shared("a", "2026-09-01", 500);
  const b = shared("b", "2026-09-02", 300);
  const full = item({ id: "s", date: "2026-09-10", createdAt: at("2026-09-10"), amount: 800, kind: "settlement", personId: "pat", direction: "in", settles: ["a", "b"] });

  it("changing a paid expense later does not bring the history back, only the difference", () => {
    const st = view([a, shared("b", "2026-09-02", 350), full]);
    expect(st.lines).toEqual([]);
    expect(st.earlier).toEqual({ PHP: 50 });
    expect(st.net).toEqual({ PHP: 50 });
  });

  it("deleting a paid expense later leaves what is now owed back", () => {
    const st = view([a, full]);
    expect(st.lines).toEqual([]);
    expect(st.earlier).toEqual({ PHP: -300 });
  });

  it("an old expense split with them only after the payment is listed, not hidden", () => {
    const st = view([a, b, shared("newly", "2026-09-03", 200, at("2026-09-03")), full]);
    expect(st.lines.map((l) => l.id)).toEqual(["newly"]);
    expect(st.earlier).toEqual({ PHP: 0 });
    expect(st.net).toEqual({ PHP: 200 });
  });

  it("what comes after is listed as before, with a part payment shown as Paid", () => {
    const st = view([a, b, full, shared("next", "2026-09-11", 100), paid("part", "2026-09-12", 40)]);
    expect(st.lines.map((l) => [l.id, l.label])).toEqual([["next", "Food"], ["part", "Paid"]]);
  });

  it("with the payment taken back (Undo or Delete), its lines are listed again", () => {
    expect(ids([a, b])).toEqual(["a", "b"]);
  });

  it("paying the difference settles it completely again", () => {
    const edited = [a, shared("b", "2026-09-02", 350), full];
    const settles = settlesOf(personLines("pat", edited), "PHP", 50);
    expect(settles).toEqual([]); // nothing new to list: the difference is all that is open
    const rest = item({ id: "s2", date: "2026-09-20", createdAt: at("2026-09-20"), amount: 50, kind: "settlement", personId: "pat", direction: "in", settles });
    const st = view([...edited, rest]);
    expect(st.lines).toEqual([]);
    expect(st.earlier).toEqual({ PHP: 0 });
    expect(st.net).toEqual({ PHP: 0 });
  });

  it("an edited expense under an earlier payment stays folded after the next payment", () => {
    const next = item({ id: "s2", date: "2026-09-20", createdAt: at("2026-09-20"), amount: 100, kind: "settlement", personId: "pat", direction: "in", settles: ["c"] });
    const st = view([a, shared("b", "2026-09-02", 350), full, shared("c", "2026-09-15", 100), next]);
    expect(st.lines).toEqual([]);
    expect(st.net).toEqual({ PHP: 50 });
  });
});

describe("settlesOf: what is kept on a payment", () => {
  const lines = personLines("pat", [shared("a", "2026-09-01", 500), shared("u", "2026-09-02", 40, at("2026-09-02"), "USD"), paid("part", "2026-09-03", 100)]);

  it("All of it lists every line in that currency, part payments included", () => {
    expect(settlesOf(lines, "PHP", 400)).toEqual(["a", "part"]);
    expect(settlesOf(lines, "USD", 40)).toEqual(["u"]);
  });
  it("Part of it keeps nothing, unless the part is the whole balance", () => {
    expect(settlesOf(lines, "PHP", 400, 399)).toBeUndefined();
    expect(settlesOf(lines, "PHP", 400, 400)).toEqual(["a", "part"]);
    expect(settlesOf(lines, "PHP", -400, 400)).toEqual(["a", "part"]);
  });
  it("lines an earlier payment already lists are not listed again", () => {
    const first = item({ id: "s", date: "2026-09-10", createdAt: at("2026-09-10"), amount: 500, kind: "settlement", personId: "pat", direction: "in", settles: ["a"] });
    const later = personLines("pat", [shared("a", "2026-09-01", 500), first, shared("c", "2026-09-15", 100)]);
    expect(settlesOf(later, "PHP", 100)).toEqual(["c"]);
  });
});

describe("the list is stored and goes with the data", () => {
  it("is kept by the store, read back onto the statement line, and accepted by import", async () => {
    const store = await LedgerStore.open("settles-1");
    await addEntry(store, { kind: "settlement", date: "2026-09-10", amount: 800, currency: "PHP", personId: "pat", direction: "in", settles: ["a", "b"] });
    const entries = await loadAllEntries(store);
    expect(entries[0]!.settles).toEqual(["a", "b"]);
    expect(personLines("pat", entries.map((entry) => ({ type: "entry" as const, date: entry.date, entry })))[0]!.settles).toEqual(["a", "b"]);
    const bundle = { format: "ledger-backup", version: 1, exportedAt: at("2026-09-11"), files: { "months/2026-09.json": { month: "2026-09", entries } } };
    expect(validateBundle(bundle as never)).toEqual([]);
    const broken = { ...bundle, files: { "months/2026-09.json": { month: "2026-09", entries: [{ ...entries[0]!, settles: "a" }] } } };
    expect(validateBundle(broken as never)[0]).toMatch(/bad settles/);
  });
});
