import { useEffect, useState, type ReactNode } from "react";
import { list, listAll, nameOf } from "../../data/collections";
import { labelShort } from "../../data/dates";
import { formatMinor } from "../../data/money";
import type { PlanRow } from "../../data/plans";
import type { Occurrence } from "../../data/rules";
import type { Person, Rule } from "../../data/schema";
import { BigAmount } from "../../ui/Amount";
import { useLedger } from "../../ui/Ledger";
import { ListRow } from "../../ui/ListRow";
import { PlanSheet } from "../ledger/PlanSheet";
import type { CardsData } from "./useCardsData";

const EVERY = { weekly: "a week", monthly: undefined, yearly: "a year" } as const;

/** Recurring payments and installments, with what they cost a month (my share). A plan opens its next payment. */
export function PlansScreen({ data, wide, header }: { data: CardsData; wide: boolean; header: ReactNode }) {
  const { store, rev } = useLedger();
  const [extra, setExtra] = useState<{ rules: Rule[]; people: Person[] }>();
  const [sel, setSel] = useState<{ ruleId: string; occ: Occurrence }>();
  const [showEnded, setShowEnded] = useState(false);
  useEffect(() => {
    let stale = false;
    void Promise.all([list(store, "rules"), listAll(store, "people")]).then(([rules, people]) => { if (!stale) setExtra({ rules, people }); });
    return () => { stale = true; };
  }, [store, rev]);

  const { plans: l, base, allAccounts } = data;
  const active = l.recurring.length + l.installments.length;

  function row(r: PlanRow) {
    const acct = r.accountId ? nameOf(r.accountId, allAccounts, "Removed account") : "No account";
    const sub = [
      r.progress && r.next && `${r.progress.left} of ${r.progress.count} left`,
      r.next ? `${r.progress ? "next" : "Next"} ${labelShort(r.next.date)}` : r.last ? `Last ${labelShort(r.last.date)}` : "No payments",
      acct,
      r.end && r.next && `ends ${labelShort(r.end)}`,
      r.split && "split",
    ].filter(Boolean).join(", ");
    return <ListRow key={r.rule.id} className={sel?.ruleId === r.rule.id && wide ? "sel" : undefined} title={r.label} sub={sub}
      value={formatMinor(r.amount, r.currency)} valueSub={EVERY[r.frequency]} chevron={!!r.next} onClick={r.next ? () => setSel({ ruleId: r.rule.id, occ: r.next! }) : undefined} />;
  }

  const sheet = sel && extra && (
    <PlanSheet key={`${sel.ruleId}@${sel.occ.date}`} docked={wide} occ={sel.occ} rule={extra.rules.find((r) => r.id === sel.ruleId)} people={extra.people} onClose={() => setSel(undefined)} />
  );

  const listing = (
    <>
      {header}
      {active + l.ended.length === 0 ? (
        <>
          <p className="emptyhead">No plans yet</p>
          <p className="emptyline2">To add one, tap Split or repeat on the Add screen.</p>
        </>
      ) : (
        <>
          <div className="hero"><BigAmount minor={l.perMonth} currency={base} /><em>a month</em></div>
          {l.unconverted > 0 && <p className="v3note">{l.unconverted} foreign {l.unconverted === 1 ? "plan has" : "plans have"} no rate and {l.unconverted === 1 ? "is" : "are"} left out.</p>}
          {l.recurring.length > 0 && <><h2 className="v3h"><span className="t">Recurring</span></h2>{l.recurring.map(row)}</>}
          {l.installments.length > 0 && <><h2 className="v3h"><span className="t">Installments</span></h2>{l.installments.map(row)}</>}
          {l.ended.length > 0 && (
            <>
              <h2 className="v3h"><span className="t">Ended</span><button type="button" className="sheetlink" aria-expanded={showEnded} onClick={() => setShowEnded(!showEnded)}>{showEnded ? "Hide" : `Show ${l.ended.length}`}</button></h2>
              {showEnded && l.ended.map(row)}
            </>
          )}
          <p className="v3note">To add one, tap Split or repeat on the Add screen.</p>
        </>
      )}
    </>
  );

  return wide ? (
    <div className="twocol"><div>{listing}</div><div>{sheet}</div></div>
  ) : (
    <>{listing}{sheet}</>
  );
}
