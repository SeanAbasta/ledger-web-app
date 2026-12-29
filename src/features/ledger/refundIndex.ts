import type { LedgerStore } from "../../data/db";
import { loadAllEntries } from "../../data/months";
import type { Entry } from "../../data/schema";

/**
 * The entries to look purchases up in: the loaded ones, plus any purchase a loaded refund points to that
 * sits in another month. Without it a refund of a split purchase counts whole in "your share".
 */
export async function withPurchases(store: LedgerStore, entries: Entry[]): Promise<Entry[]> {
  const have = new Set(entries.map((e) => e.id));
  const missing = new Set(entries.flatMap((e) => (e.refund && e.refundOf && !have.has(e.refundOf) ? [e.refundOf] : [])));
  if (!missing.size) return entries;
  return [...entries, ...(await loadAllEntries(store)).filter((e) => missing.has(e.id))];
}
