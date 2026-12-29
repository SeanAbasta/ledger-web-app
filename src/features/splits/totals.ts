import { nonZero, sumBy, type Line } from "../../data/balances";
import { formatMinor } from "../../data/money";

export interface Total { currency: string; amount: number }

/**
 * The People screen's totals, per currency: what is owed to me and what I owe are kept apart, and two
 * currencies are never added. The big figure is the base currency owed to me, else what I owe in it,
 * else the first other line; the rest follow, owed to me first.
 */
export function peopleTotals(people: Line[][], base: string): { big?: Total; lines: Total[] } {
  const owed = new Map<string, number>();
  const owe = new Map<string, number>();
  for (const lines of people) {
    for (const [c, a] of nonZero(sumBy(lines))) {
      const m = a > 0 ? owed : owe;
      m.set(c, (m.get(c) ?? 0) + a);
    }
  }
  const order = (m: Map<string, number>) => [...m].sort(([a], [b]) => (a === base ? -1 : b === base ? 1 : a.localeCompare(b))).map(([currency, amount]) => ({ currency, amount }));
  const all = [...order(owed), ...order(owe)];
  const big = all.find((t) => t.currency === base && t.amount > 0) ?? all.find((t) => t.currency === base) ?? all[0];
  return { big, lines: all.filter((t) => t !== big) };
}

/** Biggest base-currency balance first (either way round); people with none keep their order, after them. */
export function biggestIn<T extends { lines: Line[] }>(rows: T[], base: string): T[] {
  const size = (r: T) => Math.abs(sumBy(r.lines)[base] ?? 0);
  return [...rows].sort((a, b) => size(b) - size(a));
}

/**
 * A history line's figure, read against the balance it belongs to: what adds to my debt shows plain
 * when I am the one owing, and what takes from a balance shows a minus.
 */
export function lineFigure(amount: number, currency: string, owing: boolean): string {
  const v = owing ? -amount : amount;
  return `${v < 0 ? "\u2212" : owing ? "" : "+"}${formatMinor(Math.abs(v), currency)}`;
}
