import { useEffect, useState, type ReactNode } from "react";
import { nextCutoff, type CardLine } from "../../data/cards";
import { addDays, addMonths, labelShort, today } from "../../data/dates";
import { formatMinor } from "../../data/money";
import { occurrences, type Occurrence } from "../../data/rules";
import type { Person, Rule } from "../../data/schema";
import type { BankFigures } from "../../data/reconcile";
import { cardReminders } from "../../data/tripReminders";
import { list, listAll } from "../../data/collections";
import { BigAmount } from "../../ui/Amount";
import { NextIcon } from "../../ui/icons";
import { useLedger } from "../../ui/Ledger";
import { ListRow } from "../../ui/ListRow";
import { Segmented } from "../../ui/Segmented";
import { itemTags } from "../ledger/rowTags";
import { PlanSheet } from "../ledger/PlanSheet";
import { daysLate, unbilledSay } from "./due";
import { DueSheet, PaySheet } from "./PaySheet";
import { NOTHING_TYPED, ReconcileInput, ReconcileResult, type Typed } from "./Reconcile";
import type { CardInfo, CardsData } from "./useCardsData";

const TABS = ["Statement", "Not billed", "Installments"] as const;
type Tab = (typeof TABS)[number];

/** "the laptop" reads well for a plain word; other names (iPhone, TV) stay as written. */
const holder = (name: string) => (/^[A-Z][a-z]+$/.test(name) ? `the ${name.toLowerCase()}` : name);

/**
 * One card: what to pay and when, the limit, Pay and Reconcile, then what makes up the numbers.
 * `frame` puts the screen or pane title around it (the reconcile result replaces the card under its own).
 */
export function CardDetail({ data, info, frame, onOpenLedger, onOpenCardSettings, onOpenTrip }: {
  data: CardsData; info: CardInfo;
  frame: (title: string, children: ReactNode, onBack?: () => void) => ReactNode;
  onOpenLedger: (date: string) => void; onOpenCardSettings: (id: string) => void; onOpenTrip: (id: string) => void;
}) {
  const { store } = useLedger();
  const { card, st, bd } = info;
  const [tab, setTab] = useState<Tab>(st.remaining ? "Statement" : "Not billed");
  const [sheet, setSheet] = useState<"pay" | "due" | "reconcile">();
  const [typed, setTyped] = useState<Typed>(NOTHING_TYPED);
  const [bank, setBank] = useState<BankFigures>();
  const [plan, setPlan] = useState<{ occ: Occurrence; rule: Rule; people: Person[] }>();
  // Once the statement is paid off, show what comes next.
  const paidOff = !st.remaining;
  useEffect(() => { if (paidOff) setTab("Not billed"); }, [paidOff]);
  const cur = card.currency;
  const fmt = (n: number) => (n < 0 ? "\u2212" : "") + formatMinor(Math.abs(n), cur);
  const late = daysLate(st, today());
  const waiting = unbilledSay(st, cur);
  const moved = !!card.dueOverrides?.[st.cutoff];
  // After the statement is paid, paying again goes toward the next one, so no manual transfer is needed.
  const payAhead = !st.remaining && (st.paid || st.unbilled > 0);
  const owed = st.remaining + st.unbilled;
  const over = st.creditLeft !== undefined && st.creditLeft < 0;
  const used = card.limit ? Math.min(1, Math.max(0, (card.limit - (st.creditLeft ?? card.limit)) / card.limit)) : 0;
  // The same trips and amounts as data/tripReminders, worded as drawn.
  const trips = cardReminders(data.reminders, card.id, (n) => formatMinor(n, data.base)).map(({ tripId }) => {
    const r = data.reminders.find((x) => x.tripId === tripId)!;
    return { tripId, text: `${r.name} is not on this card yet, ${r.exact ? "" : "\u2248 "}${formatMinor(r.byAccount[card.id]!, data.base)}` };
  });
  const bankName = (id?: string) => data.banks.find((b) => b.id === id)?.name;

  // Open the plan's next payment in the same sheet the Ledger uses.
  async function openPlan(ruleId: string) {
    const [rules, people] = await Promise.all([list(store, "rules"), listAll(store, "people")]);
    const rule = rules.find((r) => r.id === ruleId);
    const occ = rule && occurrences(rule, addDays(today(), 1), addMonths(today(), 60))[0];
    if (rule && occ) setPlan({ rule, occ, people });
  }

  function line(l: CardLine, i: number) {
    const it = l.item;
    const x = it && (it.type === "entry" ? it.entry : it.occ);
    let title: string;
    const sub: string[] = [];
    if (l.kind === "start") { title = "Owed at start"; sub.push("before Ledger"); }
    else if (l.kind === "carried") title = l.amount >= 0 ? `Left from ${labelShort(l.date!)}` : `Credit at ${labelShort(l.date!)}`;
    else if (l.kind === "credit") title = `Credit from ${labelShort(l.date!)}`;
    else if (l.kind === "ahead") title = "Paid ahead";
    else {
      title = l.kind === "payment" ? "You paid" : x?.note || x?.category || "Charge";
      if (l.date) sub.push(labelShort(l.date));
      const from = l.kind === "payment" && x && "accountId" in x ? bankName(x.accountId) : undefined;
      if (from) sub.push(`from ${from}`);
    }
    if (it) sub.push(...itemTags(it).map((g) => (g === "recurring" ? "repeats" : g)));
    return (
      <ListRow key={i} title={title} sub={sub.length ? sub.join(", ") : undefined} value={fmt(l.amount)} />
    );
  }

  // Newest first under what was carried in.
  const carriedFirst = (lines: CardLine[]) => {
    const lead = lines.filter((l) => l.kind === "start" || l.kind === "carried" || l.kind === "credit");
    const rest = lines.filter((l) => !lead.includes(l)).reverse();
    return [...lead, ...rest.filter((l) => l.kind === "payment"), ...rest.filter((l) => l.kind !== "payment")];
  };

  if (bank) {
    return frame("Reconcile", (
        <ReconcileResult card={card} st={st} bd={bd} items={data.items} accounts={data.accounts} bank={bank}
          onChange={() => { setBank(undefined); setSheet("reconcile"); }} onDone={() => { setBank(undefined); setTyped(NOTHING_TYPED); }}
          onOpenLedger={onOpenLedger} onOpenCard={() => onOpenCardSettings(card.id)} />
    ), () => setBank(undefined));
  }

  return frame(card.name, (
    <>
      {st.remaining ? (
        <div className="hero"><BigAmount minor={st.remaining} currency={cur} /><em>to pay</em></div>
      ) : (
        <p className="hero word">Nothing to pay</p>
      )}
      {waiting && <p className="heronext">{waiting}</p>}
      {!st.remaining && <p className="herosub">{st.paid ? "Paid. " : ""}Next statement {labelShort(nextCutoff(card, st.cutoff))}</p>}
      {st.remaining > 0 && (
        <p className="herosub">
          {late === 0 ? "Due today" : `Due ${labelShort(st.due)}`}
          {late !== undefined && late > 0 && <>, <b className="warnink">{late} {late === 1 ? "day" : "days"} late</b></>}
          {moved && <span className="movedword">moved</span>}
          <button type="button" className="sheetlink inline" aria-label={`Change the due date, now ${labelShort(st.due)}`} onClick={() => setSheet("due")}>Change</button>
        </p>
      )}
      {trips.map((t) => <button key={t.tripId} type="button" className="tripgo" onClick={() => onOpenTrip(t.tripId)}>{t.text}<NextIcon /></button>)}
      {st.creditLeft !== undefined && (
        <>
          <div className={over ? "limitbar over" : "limitbar"} role="meter" aria-label="Credit used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used * 100)} aria-valuetext={`${Math.round(used * 100)}% of the limit used`}>
            <i style={{ width: `${used > 0 ? Math.max(2, used * 100) : 0}%` }} />
          </div>
          {over ? (
            <p className="limitsay"><b>{formatMinor(-st.creditLeft, cur)} over</b> your {formatMinor(card.limit!, cur)} limit
              <small>You owe {fmt(owed)}{st.holds.length === 1 ? `, and ${holder(st.holds[0]!.name)} holds ${formatMinor(st.holds[0]!.amount, cur)}` : st.holds.length > 1 ? `, and installments hold ${formatMinor(st.futureInstallments, cur)}` : ""}</small></p>
          ) : (
            <p className="limitsay"><b>{formatMinor(st.creditLeft, cur)} left</b> of {formatMinor(card.limit!, cur)}</p>
          )}
        </>
      )}
      {st.skipped > 0 && <p className="v3note">{st.skipped} foreign {st.skipped === 1 ? "amount has" : "amounts have"} no rate and {st.skipped === 1 ? "is" : "are"} left out.</p>}
      <div className="pairbtns">
        {st.remaining > 0 && <button type="button" className="btn" onClick={() => setSheet("pay")}>Pay</button>}
        {payAhead && <button type="button" className="btn ghost" onClick={() => setSheet("pay")}>Pay ahead</button>}
        <button type="button" className="btn ghost" onClick={() => setSheet("reconcile")}>Reconcile with bank</button>
      </div>
      <div className="v3seg"><Segmented label="Card view" value={tab} options={TABS} onChange={setTab} /></div>

      {tab === "Statement" && (
        <>
          <h2 className="v3h"><span className="t">{st.statement || bd.statement.length ? `Statement of ${labelShort(st.cutoff)}` : `No statement on ${labelShort(st.cutoff)}`}</span></h2>
          {/* A moved due date can still be put back after the statement is paid: it is said with that statement. */}
          {!st.remaining && st.statement > 0 && moved && (
            <p className="v3note duemoved">
              Due {labelShort(st.due)}, moved.
              <button type="button" className="sheetlink inline" aria-label={`Change the due date, now ${labelShort(st.due)}`} onClick={() => setSheet("due")}>Change</button>
            </p>
          )}
          {bd.statement.length > 0 ? carriedFirst(bd.statement).map(line) : <p className="v3note">Nothing on this statement.</p>}
          {st.statement === 0 && bd.statement.length > 0 && <p className="v3note">The card was in credit at the cut-off, so there is nothing to pay. The credit goes toward the next bill.</p>}
          {bd.paidSince.length > 0 && (
            <>
              <h2 className="v3h"><span className="t">Paid since {labelShort(st.cutoff)}</span></h2>
              {[...bd.paidSince].reverse().map(line)}
              <ListRow className="total-line" title="Left to pay" value={st.remaining ? fmt(st.remaining) : "Paid"} />
            </>
          )}
        </>
      )}

      {tab === "Not billed" && (
        <>
          <h2 className="v3h"><span className="t">Since {labelShort(st.cutoff)}</span>{st.remaining > 0 && <span>{fmt(st.unbilled)}</span>}</h2>
          {bd.unbilled.length > 0 ? carriedFirst(bd.unbilled).map(line) : <p className="v3note">Nothing since the cut-off.</p>}
          {bd.unbilled.length > 0 && <p className="v3note">These go on the {labelShort(nextCutoff(card, st.cutoff))} statement.</p>}
        </>
      )}

      {tab === "Installments" && (
        <>
          <h2 className="v3h"><span className="t">Still to be charged</span><span>{fmt(st.futureInstallments)}</span></h2>
          {st.holds.map((h) => (
            <ListRow key={h.ruleId} title={h.name} sub={`${h.count ? `${h.done} of ${h.count} paid` : `${h.left} left`}, ${formatMinor(h.each, cur)} on ${labelShort(h.next)}`} value={fmt(h.amount)} chevron onClick={() => void openPlan(h.ruleId)} />
          ))}
          <p className="v3note">{st.holds.length > 0 ? "This uses up your limit until it is charged." : "No installment plans on this card."}</p>
        </>
      )}

      {sheet === "pay" && <PaySheet card={card} st={st} banks={data.banks} defaultBank={data.salaryAccount} defaults={data.defaults} onClose={() => setSheet(undefined)} />}
      {sheet === "due" && <DueSheet card={card} st={st} onClose={() => setSheet(undefined)} />}
      {sheet === "reconcile" && <ReconcileInput card={card} typed={typed} onTyped={setTyped} onCompare={(b) => { setSheet(undefined); setBank(b); }} onClose={() => setSheet(undefined)} />}
      {plan && <PlanSheet occ={plan.occ} rule={plan.rule} people={plan.people} onClose={() => setPlan(undefined)} />}
    </>
  ));
}
