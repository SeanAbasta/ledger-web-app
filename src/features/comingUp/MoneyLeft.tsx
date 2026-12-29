import { shownMoney } from "../../ui/shownMoney";
import { useState } from "react";
import { toBase } from "../../data/base";
import { personLines } from "../../data/balances";
import { nameOf } from "../../data/collections";
import { daysBetween, labelShort } from "../../data/dates";
import { formatMinor } from "../../data/money";
import type { Occurrence } from "../../data/rules";
import { useNav } from "../../ui/nav";
import { NextIcon } from "../../ui/icons";
import { Hero } from "../overview/Hero";
import { LinkRow } from "../overview/LinkRow";
import { PlanSheet } from "../ledger/PlanSheet";
import type { MoneyData } from "./loadMoney";

const below = (n: number, base: string) => (n < 0 ? `${formatMinor(-n, base)} short` : formatMinor(n, base));

/** Money left after bills: if you paid everything listed today. The rows add up to the headline. */
export function MoneyLeft({ d }: { d: MoneyData }) {
  const { go } = useNav();
  const [occ, setOcc] = useState<Occurrence>();
  const { money: m, base, today: t, owed, world, allAccounts } = d;
  const acct = (id: string) => nameOf(id, allAccounts, "Removed account");
  const card = (id: string) => go({ tab: "Overview", sub: "card", id });
  const short = m.left < 0;
  const share = m.bank > 0 ? Math.max(0, Math.min(1, m.left / m.bank)) : 0;

  const rows = [
    ...m.statements.map((s) => ({
      date: s.due,
      late: s.due < t,
      node: (
        <div key={s.cardId} className="ov-link static">
          <span className="m">{acct(s.cardId)}
            <small>
              {s.due < t ? <>{labelShort(s.due)}, <b className="ov-warn">{daysBetween(s.due, t)} {daysBetween(s.due, t) === 1 ? "day" : "days"} late</b></>
                : <>{s.due === t ? "due today" : labelShort(s.due)}, <button type="button" className="ov-inline" onClick={() => card(s.cardId)}>see statement</button></>}
            </small>
          </span>
          <span className="a">{formatMinor(s.amount, base)}</span>
          <button type="button" className="ov-pay" aria-label={`Pay ${acct(s.cardId)}`} onClick={() => card(s.cardId)}>Pay</button>
        </div>
      ),
    })),
    ...m.pays.map((p) => ({
      date: p.date,
      late: false,
      node: <LinkRow key={p.key} label={p.label} sub={p.split ? `${labelShort(p.date)}, your share of ${formatMinor(p.amount, p.currency)}` : labelShort(p.date)}
        value={p.yours === undefined ? "no rate" : formatMinor(p.yours, base)} onClick={() => (p.occ ? setOcc(p.occ) : go({ tab: "Ledger", date: p.date }))} />,
    })),
  ].sort((a, b) => Number(b.late) - Number(a.late) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  // Who I owe: one is named, with what it was for.
  const creditors = owed.people.filter((p) => p.base < 0);
  const one = creditors.length === 1 ? creditors[0]! : undefined;
  const why = one ? [...personLines(one.person.id, d.items)].reverse().find((l) => l.amount < 0) : undefined;
  // What the scheduled card charges add up to, at the full price the card is charged.
  const charged = d.soon.charges.map((c) => toBase({ amount: c.amount, currency: c.currency, rate: c.entry?.rate }, base));
  const chargedSum = charged.reduce<number>((a, n) => a + (n ?? 0), 0);
  const chargedSkipped = charged.filter((n) => n === undefined).length;
  const [laterOpen, setLaterOpen] = useState(false);
  const billedOnCards = d.cards.filter((c) => Math.max(0, c.st.remaining + c.st.unbilled) - c.st.remaining !== 0);

  return (
    <div className="ov-money">
      <Hero minor={Math.abs(m.left)} currency={base} word={short ? "short" : "left"} />
      <p className="ov-say">if you paid everything below today</p>
      <div className={short ? "ov-bar short" : "ov-bar"} aria-hidden="true"><i style={{ width: short ? "100%" : `${share * 100}%` }} /></div>
      <div className="ov-kv"><span>In your bank accounts</span><span>{shownMoney(m.bank, base)}</span></div>
      <h2 className="ov-h2">Still to pay<span>{m.stillToPay > 0 ? "−" : ""}{formatMinor(m.stillToPay, base)}</span></h2>
      {rows.map((r) => r.node)}
      {m.notBilled !== 0 && (
        <LinkRow label={m.notBilled < 0 ? "Paid ahead on cards" : "Card spending not billed yet"}
          sub={billedOnCards.length === 1 ? acct(billedOnCards[0]!.cardId) : billedOnCards.length === 2 ? "Both cards" : "All cards"}
          value={(m.notBilled < 0 ? "−" : "") + formatMinor(Math.abs(m.notBilled), base)} onClick={() => go({ tab: "Overview", sub: "cards" })} />
      )}
      {m.iOwe > 0 && (
        <LinkRow label={one ? `You owe ${one.person.name}` : "You owe people"} sub={why ? `${why.label}, ${labelShort(why.date)}` : undefined}
          value={formatMinor(m.iOwe, base)} onClick={() => go({ tab: "People", id: one?.person.id })} />
      )}
      {!rows.length && m.notBilled === 0 && m.iOwe === 0 && <p className="ov-note">Nothing to pay right now.</p>}
      {owed.owedToMe > 0 && (
        <div className="ov-kv back"><span>If everyone pays you back</span><span className={m.ifPaidBack >= 0 && !short ? "pos" : undefined}>{below(m.ifPaidBack, base)}</span></div>
      )}
      {d.soon.paid.length > 0 && <p className="ov-note">Paid: {d.soon.paid.map((p) => `${acct(p.cardId)} ${formatMinor(p.amount, base)}`).join(", ")}</p>}
      {!world.accounts.length && <p className="ov-note">Add accounts in Settings.</p>}
      {d.soon.unconverted > 0 && <p className="ov-note">{d.soon.unconverted} left out (no rate).</p>}
      {owed.skipped > 0 && <p className="ov-note">{owed.skipped} foreign {owed.skipped === 1 ? "balance has" : "balances have"} no rate and {owed.skipped === 1 ? "is" : "are"} left out.</p>}
      {d.balances.skipped > 0 && <p className="ov-note">{d.balances.skipped} left out of the bank total (no rate).</p>}
      {d.soon.charges.length > 0 && (
        <div className="ov-later">
          <button type="button" className="ov-link" aria-expanded={laterOpen} onClick={() => setLaterOpen(!laterOpen)}>
            <span className="m">Later on your cards</span>
            <span className="a">{formatMinor(chargedSum, base)}</span>
            <span className={laterOpen ? "go down" : "go"} aria-hidden="true"><NextIcon /></span>
          </button>
          {laterOpen && (
            <>
              <p className="ov-note">Not taken off above.</p>
              {chargedSkipped > 0 && <p className="ov-note">{chargedSkipped} not in the total (no rate).</p>}
              {d.soon.charges.map((c) => (
                <LinkRow key={c.key} label={c.label}
                  sub={`${labelShort(c.date)}, ${acct(c.cardId)}, ${labelShort(c.billDue)} bill${c.split && c.yours !== undefined ? `, yours ${formatMinor(c.yours, base)}` : ""}`}
                  value={formatMinor(c.amount, c.currency)} onClick={() => (c.occ ? setOcc(c.occ) : go({ tab: "Ledger", date: c.date }))} />
              ))}
            </>
          )}
        </div>
      )}
      {occ && <PlanSheet occ={occ} rule={world.rules.find((r) => r.id === occ.ruleId)} people={world.people} onClose={() => setOcc(undefined)} />}
    </div>
  );
}
