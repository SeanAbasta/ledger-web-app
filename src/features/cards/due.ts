import type { CardStatus } from "../../data/cards";
import { formatMinor } from "../../data/money";

const day = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

/** Days the statement is past its due date with something unpaid; 0 on the date itself; undefined otherwise. */
export function daysLate(st: CardStatus, today: string): number | undefined {
  if (!st.remaining || st.due > today) return undefined;
  return Math.round((day(today) - day(st.due)) / 86400000);
}

/** Late cards first (longest overdue), then those with something to pay (soonest due), then the rest. */
export function payOrder<T extends { st: CardStatus }>(cards: T[], today: string): T[] {
  const rank = ({ st }: T) => (!st.remaining ? 2 : (daysLate(st, today) ?? 0) > 0 ? 0 : 1);
  return [...cards].sort((a, b) => rank(a) - rank(b) || (rank(a) < 2 ? a.st.due.localeCompare(b.st.due) : 0));
}

/** On a card with nothing due: what is waiting for the next statement, or what was paid ahead of it. */
export function unbilledSay(st: CardStatus, currency: string): string | undefined {
  if (st.remaining || !st.unbilled) return undefined;
  return st.unbilled > 0 ? `${formatMinor(st.unbilled, currency)} not billed yet` : `${formatMinor(-st.unbilled, currency)} paid ahead`;
}
