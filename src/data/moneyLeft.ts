// Money left after bills. Nothing new is worked out about cards or the forecast: this only adds up what
// accountBalances, cardStatus, comingUp and owedSummary already say, into rows that sum to the headline.
import type { OwedSummary } from "./balances";
import type { CardStatus } from "./cards";
import type { ComingUp, PayRow } from "./comingUp";
import { accountsWhatIf } from "./summary";
import type { Minor } from "./schema";

export interface MoneyLeft {
  bank: Minor;
  /** Cards whose last statement is not fully paid. */
  statements: { cardId: string; amount: Minor; due: string }[];
  /** All card spending not billed yet. Negative when a card is paid ahead. */
  notBilled: Minor;
  /** Bank payments in the next 30 days. */
  pays: PayRow[];
  iOwe: Minor;
  /** Everything taken off the bank balance. */
  stillToPay: Minor;
  left: Minor;
  /** left, plus what people owe me. */
  ifPaidBack: Minor;
}

export function moneyLeft(opts: { bank: Minor; cards: { cardId: string; st: CardStatus }[]; soon: Pick<ComingUp, "bills">; owed: Pick<OwedSummary, "owedToMe" | "iOwe"> }): MoneyLeft {
  const { bank, cards, soon, owed } = opts;
  const card = accountsWhatIf(bank, 0, cards.map((c) => c.st)).cards?.amount ?? 0;
  const statements = cards.filter((c) => c.st.remaining > 0).map((c) => ({ cardId: c.cardId, amount: c.st.remaining, due: c.st.due }));
  const notBilled = card - statements.reduce((a, s) => a + s.amount, 0);
  const pays = soon.bills.filter((b): b is PayRow => b.kind === "pay");
  const stillToPay = card + pays.reduce((a, p) => a + (p.yours ?? 0), 0) + owed.iOwe;
  const left = bank - stillToPay;
  return { bank, statements, notBilled, pays, iOwe: owed.iOwe, stillToPay, left, ifPaidBack: left + owed.owedToMe };
}
