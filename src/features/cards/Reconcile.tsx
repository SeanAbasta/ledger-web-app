import { useState, type ReactNode } from "react";
import { canBillNext, type CardBreakdown, type CardLine, type CardStatus } from "../../data/cards";
import { labelShort } from "../../data/dates";
import { formatMinor, parseMinor } from "../../data/money";
import { updateEntry } from "../../data/months";
import { reconcile, type BankCheck, type BankFigures, type BankField, type Cause } from "../../data/reconcile";
import type { LedgerItem } from "../../data/rules";
import { monthOf, type Account } from "../../data/schema";
import { BigAmount } from "../../ui/Amount";
import { CheckIcon } from "../../ui/icons";
import { useLedger } from "../../ui/Ledger";
import { MoneyInput } from "../../ui/MoneyInput";
import { Sheet } from "../../ui/Sheet";
import { useSync } from "../../ui/Sync";
import { SheetHead } from "./SheetHead";

const LABEL: Record<BankField, string> = { statement: "Last statement", outstanding: "Total owed", available: "Credit left" };
export type Typed = Record<BankField, string>;
export const NOTHING_TYPED: Typed = { statement: "", outstanding: "", available: "" };

/** Type what the bank app shows. Nothing typed here is saved. */
export function ReconcileInput({ card, typed, onTyped, onCompare, onClose }: {
  card: Account; typed: Typed; onTyped: (t: Typed) => void; onCompare: (bank: BankFigures) => void; onClose: () => void;
}) {
  const [error, setError] = useState("");
  const fields: BankField[] = card.limit === undefined ? ["statement", "outstanding"] : ["statement", "outstanding", "available"];

  function compare() {
    setError("");
    const bank: BankFigures = {};
    for (const f of fields) {
      if (!typed[f].trim()) continue;
      const v = parseMinor(typed[f], card.currency);
      if (v === null) return setError(`Enter a valid ${LABEL[f].toLowerCase()}`);
      bank[f] = v;
    }
    if (!Object.keys(bank).length) return setError("Type at least one figure from the bank app");
    onCompare(bank);
  }

  return (
    <Sheet onClose={onClose}>
      <SheetHead title="Reconcile" onAction={onClose} />
      <p className="v3note">Type what your bank app shows for {card.name}. Fill in any you have. Nothing here is saved.</p>
      <form className="v3form" onSubmit={(e) => { e.preventDefault(); compare(); }}>
        {fields.map((f) => (
          <label key={f} className="field"><b>{LABEL[f]}</b>
            <MoneyInput aria-label={LABEL[f]} placeholder="Optional" currency={card.currency} value={typed[f]} onChange={(v) => onTyped({ ...typed, [f]: v })} /></label>
        ))}
        {error && <p className="err" role="alert">{error}</p>}
        <button type="submit" className="btn wide">Compare</button>
      </form>
    </Sheet>
  );
}

/**
 * The result: how far apart, and the likely causes. Worked out from the live card numbers, so moving
 * charges updates it at once. Only "Bill on next statement" saves anything (owner's choice).
 */
export function ReconcileResult({ card, st, bd, items, accounts, bank, onChange, onDone, onOpenLedger, onOpenCard }: {
  card: Account; st: CardStatus; bd: CardBreakdown; items: LedgerItem[]; accounts: Account[]; bank: BankFigures;
  onChange: () => void; onDone: () => void; onOpenLedger: (date: string) => void; onOpenCard: () => void;
}) {
  const { store, changed } = useLedger();
  const { readOnly } = useSync();
  const [error, setError] = useState("");
  const checks = reconcile(card.id, st, bd, items, bank);
  const gaps = checks.filter((c) => c.diff !== 0);
  const matches = checks.filter((c) => c.diff === 0);
  const cur = card.currency;
  const fmt = (n: number) => (n < 0 ? "\u2212" : "") + formatMinor(Math.abs(n), cur);
  const abs = (n: number) => formatMinor(Math.abs(n), cur);
  const account = (id?: string) => accounts.find((a) => a.id === id)?.name ?? "no account";
  const name = (it: LedgerItem) => { const x = it.type === "entry" ? it.entry : it.occ; return x.note || x.category || "Entry"; };
  const way = (c: BankCheck) => (c.field === "available" ? (c.diff > 0 ? "less credit" : "more credit") : c.diff > 0 ? "higher" : "lower");

  // Charges in a posting-lag cause that can still be moved (one-off entries near the cut-off, not moved yet).
  const movable = (ls: CardLine[]) => ls.filter((l) => l.item?.type === "entry" && !l.item.entry.nextBill && canBillNext(card, l.item.date));
  async function billNext(ls: CardLine[]) {
    setError("");
    try {
      for (const l of movable(ls)) if (l.item?.type === "entry") await updateEntry(store, monthOf(l.item.entry.date), l.item.entry.id, { nextBill: true });
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not move them");
    }
  }

  const box = (key: number, title: string, text: string, ...buttons: ReactNode[]) => (
    <div key={key} className="recon-box">
      <div className="msgbox"><b>{title}</b><span>{text}</span></div>
      {buttons}
    </div>
  );
  const openDay = (date: string, label: string) => <button key="open" type="button" className="btn ghost wide" onClick={() => onOpenLedger(date)}>{label}</button>;

  function cause(c: BankCheck, x: Cause, i: number) {
    const higher = c.diff > 0;
    const gap = abs(c.diff);
    if (x.kind === "posting") {
      return box(i, `${x.lines.length} charges on ${labelShort(x.date)} add up to ${gap}`,
        c.field !== "statement" ? (higher ? "The bank may not have posted them yet." : "The bank may have posted them before Ledger did.") : `The bank may bill them on ${higher ? "the next" : "an earlier"} statement.`,
        c.field === "statement" && higher && movable(x.lines).length === x.lines.length && <button key="next" type="button" className="btn ghost wide" disabled={readOnly} onClick={() => void billNext(x.lines)}>Bill on next statement</button>,
        openDay(x.date, `Open ${labelShort(x.date)} in the Ledger`));
    }
    if (x.kind === "pending") return box(i, `Everything since ${labelShort(st.cutoff)} is ${abs(x.amount)}`, "The bank may still show it as pending.");
    if (x.kind === "entry") {
      const e = x.item.type === "entry" ? x.item.entry : x.item.occ;
      return box(i, `${name(x.item)} on ${labelShort(x.item.date)} is ${gap}`,
        x.onCard ? "It may be on another statement, typed wrong, or on the wrong card." : `It is saved on ${account(e.accountId)}. It may belong on this card.`,
        openDay(x.item.date, "Open it in the Ledger"));
    }
    if (x.kind === "share") return box(i, `A split share of ${name(x.item)} on ${labelShort(x.item.date)} is ${gap}`, "Check who paid and how it was split.", openDay(x.item.date, "Open it in the Ledger"));
    return higher
      ? box(i, "No charge explains this", "Look for a charge entered twice or on the wrong card.")
      : box(i, "No charge explains this", "It is likely interest, a fee, or a balance from before you started Ledger.",
        <button key="set" type="button" className="btn ghost wide" onClick={onOpenCard}>Set owed before Ledger</button>);
  }

  const first = gaps[0];
  return (
    <div className="reconview" aria-live="polite">
      {first ? (
        <>
          <div className="hero"><BigAmount minor={Math.abs(first.diff)} currency={cur} /><em>{way(first)}</em></div>
          <p className="herosub">in Ledger than at your bank</p>
        </>
      ) : (
        <>
          <p className="hero word">All matches</p>
          <p className="herosub">{card.name} agrees with your bank</p>
        </>
      )}
      {gaps.map((c, i) => (
        <section key={c.field}>
          <h2 className="v3h"><span className="t">{card.name}, {LABEL[c.field].toLowerCase()}</span>{i > 0 && <span>{abs(c.diff)} {way(c)}</span>}</h2>
          <div className="li"><span className="li-main">Your bank says</span><span className="li-value">{fmt(c.bank)}</span></div>
          <div className="li"><span className="li-main">Ledger says</span><span className="li-value">{fmt(c.ledger)}</span></div>
          {c.causes.map((x, j) => cause(c, x, j))}
        </section>
      ))}
      {error && <p className="err" role="alert">{error}</p>}
      {matches.length > 0 && (
        <div className="matches">
          {matches.map((c) => (
            <div key={c.field} className="li">
              <i className="ck" aria-hidden="true"><CheckIcon /></i>
              <span className="li-main">{LABEL[c.field]}{first && " matches"}{!first && <span className="visually-hidden"> matches</span>}</span>
              <span className="li-value">{fmt(c.ledger)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="pairbtns bottom">
        <button type="button" className="btn ghost" onClick={onChange}>Change the numbers</button>
        <button type="button" className="btn" onClick={onDone}>Done</button>
      </div>
    </div>
  );
}
