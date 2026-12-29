import { describe, expect, it } from "vitest";
import { LedgerStore } from "../src/data/db";
import { addEntry, addRefund, loadEntries } from "../src/data/months";
import { ledgerItems } from "../src/data/rules";
import { indexEntries } from "../src/data/summary";
import { withPurchases } from "../src/features/ledger/refundIndex";
import { dayShare } from "../src/features/ledger/rowShare";

describe("a refund of a split purchase from another month", () => {
  it("counts at my share", async () => {
    const store = await LedgerStore.open("test-refund-months");
    const bought = await addEntry(store, {
      kind: "expense", currency: "PHP", category: "Shopping", date: "2026-11-20", amount: 100000,
      split: { paidBy: "me", mode: "half", shares: [{ personId: "alex", amount: 50000 }] },
    });
    await addRefund(store, bought, 100000, "2026-12-03");
    const december = await loadEntries(store, "2026-12-01", "2026-12-31");
    const day = ledgerItems(december, [], "2026-12-03", "2026-12-03");
    expect(dayShare(day, "PHP", indexEntries(december))).toBe(-100000);
    expect(dayShare(day, "PHP", indexEntries(await withPurchases(store, december)))).toBe(-50000);
  });
});
