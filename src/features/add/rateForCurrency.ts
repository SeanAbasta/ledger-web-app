import type { Account } from "../../data/schema";

/**
 * The rate to show after the currency is changed. A rate belongs to the currency it was filled for, so the old
 * one is never carried over: it is put aside in `kept`, and the new currency takes the rate kept for it (typed,
 * or saved on the entry), else the trip's, else the one set on an account in that currency, else none.
 */
export function switchRate(kept: Record<string, string>, from: string, rate: string, to: string, known: { base: string; trip?: Record<string, string>; accounts?: Account[] }): string {
  if (from === to) return rate;
  if (from) kept[from] = rate;
  if (to === known.base) return "";
  const onAccount = (known.accounts ?? []).filter((a) => a.currency === to && a.rate).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0]?.rate;
  return kept[to] || known.trip?.[to] || onAccount || "";
}

/**
 * The rate a trip's next new expense starts with: the trip's for that currency, not one typed on the last
 * expense. A currency the trip had no rate for takes the one just typed, which the trip now keeps.
 */
export const nextTripRate = (currency: string, base: string, tripRates: Record<string, string>, typed: string): string =>
  currency === base ? "" : tripRates[currency] ?? typed;
