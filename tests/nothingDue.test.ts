import { describe, expect, it } from "vitest";
import { cardStatus } from "../src/data/cards";
import { ledgerItems, newestFirst } from "../src/data/rules";
import type { Account, Entry } from "../src/data/schema";
import { unbilledSay } from "../src/features/cards/due";

const card: Account = { id: "C", name: "Card A", currency: "PHP", openingBalance: 0, type: "card", statementDay: 5, dueDays: 20, updatedAt: "x" };
const e = (id: string, date: string, pesos: number, extra: Partial<Entry> = {}): Entry => ({
  id, kind: "expense", date, amount: pesos * 100, currency: "PHP", accountId: "C", createdAt: id, updatedAt: "x", ...extra,
});
const pay = (pesos: number) => e("p", "2026-12-10", pesos, { kind: "transfer", accountId: "B", toAccountId: "C" });
const say = (entries: Entry[]) => unbilledSay(cardStatus(card, ledgerItems(entries, [], "0000-01-01", "2026-12-20"), [], "2026-12-20"), "PHP");
// The same words on the card page and in the Cards and accounts list.
const after = e("b", "2026-12-08", 8000);

describe("a card with nothing due", () => {
  it("says what is not billed yet", () => expect(say([after])).toMatch(/8,000\.00 not billed yet$/));
  it("says nothing when there is nothing at all", () => expect(say([])).toBeUndefined());
  it("shows what remains when part is paid ahead", () => expect(say([after, pay(5000)])).toMatch(/3,000\.00 not billed yet$/));
  it("says paid ahead when more was paid than spent", () => expect(say([after, pay(10000)])).toMatch(/^[^-\u2212]*2,000\.00 paid ahead$/));
  it("leaves a card with something due as it was", () => expect(say([e("a", "2026-12-01", 1000), after])).toBeUndefined());
});

describe("expenses saved at the same moment", () => {
  it("list in the Ledger's order whatever order they arrive in, as on a finished trip", () => {
    const same = ["a", "b", "c"].map((id) => e(id, "2026-12-08", 100, { createdAt: "t", tripId: "T" }));
    const order = (list: Entry[]) => list.map((x) => ({ type: "entry" as const, date: x.date, entry: x })).sort(newestFirst).map((x) => x.entry.id);
    const ledger = ledgerItems(same, [], "0000-01-01", "2026-12-20").map((x) => (x.type === "entry" ? x.entry.id : ""));
    expect(order([same[1]!, same[2]!, same[0]!])).toEqual(ledger);
    expect(order([...same].reverse())).toEqual(ledger);
  });
});
