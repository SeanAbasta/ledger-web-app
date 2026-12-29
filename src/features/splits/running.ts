import type { Statement } from "../../data/balances";

/** The balance after each history line, as 2.1.5 showed it under the line. */
export function runningBalances(st: Pick<Statement, "earlier" | "lines">): number[] {
  const run: Record<string, number> = { ...st.earlier };
  return st.lines.map((l) => (run[l.currency] = (run[l.currency] ?? 0) + l.amount));
}
