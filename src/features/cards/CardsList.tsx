import { useState } from "react";
import { labelShort, today } from "../../data/dates";
import { formatMinor } from "../../data/money";
import { NextIcon } from "../../ui/icons";
import { ListRow } from "../../ui/ListRow";
import { FixSheet } from "../dashboard/FixSheet";
import { daysLate, payOrder, unbilledSay } from "./due";
import type { CardInfo, CardsData } from "./useCardsData";

const money = (n: number, cur: string) => (n < 0 ? "\u2212" : "") + formatMinor(Math.abs(n), cur);

function cardSub({ st, card }: CardInfo) {
  if (st.remaining > 0) {
    const late = daysLate(st, today());
    if (late === 0) return <span className="warnink">Due today</span>;
    return <span>Due {labelShort(st.due)}{late !== undefined && <span className="warnink">, {late} {late === 1 ? "day" : "days"} late</span>}</span>;
  }
  return unbilledSay(st, card.currency);
}

/** Cards and accounts: what each card asks for now, the bank balances, and the plans. */
export function CardsList({ data, selected, onCard, onPlans, onSettings }: {
  data: CardsData; selected?: string; onCard: (id: string) => void; onPlans: () => void; onSettings: () => void;
}) {
  const [fixing, setFixing] = useState(false);
  const { cards, balances, plans, base, orphans } = data;
  const fixable = orphans.entries.length + orphans.rules.length > 0;
  const sorted = payOrder(cards, today());
  const skipped = cards.reduce((n, c) => n + c.st.skipped, 0) + balances.skipped;
  return (
    <>
      {cards.length > 0 && (
        <>
          <h2 className="v3h"><span className="t">Cards</span><span>to pay now</span></h2>
          {sorted.map((c) => {
            const sub = cardSub(c);
            return (
              <button type="button" key={c.card.id} className={c.card.id === selected ? "li cardrow sel" : "li cardrow"} aria-current={c.card.id === selected ? "true" : undefined} onClick={() => onCard(c.card.id)}>
                <i className={`cardface face-${c.color}`} aria-hidden="true" />
                <span className="li-main"><span className="li-title">{c.card.name}</span>{sub && <span className="li-sub">{sub}</span>}</span>
                <span className={c.st.remaining ? "li-value" : "li-value none"}>{c.st.remaining ? formatMinor(c.st.remaining, c.card.currency) : "Nothing to pay"}</span>
                <span className="li-chev" aria-hidden="true"><NextIcon /></span>
              </button>
            );
          })}
        </>
      )}
      {(balances.accounts.length > 0 || balances.unassigned !== 0 || fixable) && (
        <>
          <h2 className="v3h"><span className="t">Bank accounts</span><span>{money(balances.totalBase, base)}</span></h2>
          {balances.accounts.map(({ account, balance }) => <ListRow key={account.id} title={account.name} value={money(balance, account.currency)} />)}
          {(balances.unassigned !== 0 || fixable) && (
            <ListRow title={<>Other{fixable && <button type="button" className="sheetlink inline" title="Move what was on removed accounts" onClick={() => setFixing(true)}>Fix</button>}</>} value={money(balances.unassigned, base)} />
          )}
        </>
      )}
      <h2 className="v3h"><span className="t">Plans</span><span>{formatMinor(plans.perMonth, base)} a month</span></h2>
      <ListRow title="Recurring payments" value={plans.recurring.length} chevron onClick={onPlans} />
      <ListRow title="Installments" value={plans.installments.length} chevron onClick={onPlans} />
      {skipped > 0 && <p className="v3note">{skipped} foreign {skipped === 1 ? "amount has" : "amounts have"} no rate and {skipped === 1 ? "is" : "are"} left out.</p>}
      <ListRow className="addaccounts" title="Add or edit accounts" chevron onClick={onSettings} />
      {fixing && <FixSheet o={data.orphans} all={data.allAccounts} onClose={() => setFixing(false)} />}
    </>
  );
}
