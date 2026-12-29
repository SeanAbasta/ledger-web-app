import { useEffect, useState } from "react";
import { dueFor } from "../../data/cards";
import { nameOf } from "../../data/collections";
import { CURRENCIES } from "../../data/currencies";
import { labelShort } from "../../data/dates";
import { formatMinor } from "../../data/money";
import { hasName, keptKey, payerForMode } from "../../data/splitForm";
import { myShare } from "../../data/splits";
import type { Entry, Trip, TripItem } from "../../data/schema";
import { AccountOptions } from "../../ui/AccountOptions";
import { categoryChips, visibleChips } from "../../ui/categoryChipList";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { confirmLabel } from "../../ui/confirm";
import { NextIcon } from "../../ui/icons";
import { MoneyInput } from "../../ui/MoneyInput";
import { useFitChips } from "../../ui/useFitChips";
import { Segmented } from "../../ui/Segmented";
import { MODE_LABEL } from "../../ui/splitLabels";
import { PickDate, PickSelect } from "../add/parts";
import { modesFor } from "../add/splitPreview";
import { useExpenseForm } from "../add/useExpenseForm";

/** A saved expense, refund or salary payment, as drawn in edit-expense. The fields and Save are the Add form's own. */
export function EditExpense({ entry, onDone, onRefund, trip, of }: {
  entry: Entry; onDone: () => void; onRefund?: () => void;
  /** The trip a posted entry came from: a row that opens it. */
  trip?: { name: string; open: () => void };
  /** A trip's own expense: Save and Delete write the trip item. */
  of?: { trip: Trip; item: TripItem };
}) {
  const f = useExpenseForm({ entry, onDone, trip: of });
  const { settings, accounts, amount, setAmount, rate, setRate, category, setCategory, note, setNote, date, setDate, accountId, setAccountId, split, setSplit, paidBy, setPaidBy, mode, setMode, names, newName, setNewName, custom, setCustom, kept, picks, chips } = f;
  const [allCats, setAllCats] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const currency = f.currency || entry.currency;
  // A whole amount reads "412", as drawn.
  useEffect(() => { setAmount((a) => a.replace(/\.00$/, "")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const short = visibleChips(settings.categories, category);
  const cats = allCats ? categoryChips(settings.categories, category) : short.shown;
  const catRow = useFitChips(short.more, allCats);
  const value = !split || !picks.length ? "Not split" : paidBy === "me" ? `With ${picks.map(([, n]) => n).join(", ")}` : `${[...picks, ...kept.map((k) => [keptKey(k.id), k.name] as const)].find(([k]) => k === paidBy)?.[1] ?? "They"} paid`;
  const preview = split ? f.preview : undefined;
  // Picking someone turns the split on; unpicking the last one turns it off.
  const tap = (n: string) => {
    const last = hasName(names, n) && picks.length === 1 && !kept.length;
    f.tap(n);
    setSplit(!last);
    if (last) { setPaidBy("me"); setMode("half"); }
  };
  const add = () => {
    if (!newName.trim()) return;
    f.add();
    setSplit(true);
  };

  return (
    <form className="lg-form" onSubmit={(e) => { e.preventDefault(); void f.save(); }}>
      <div className="lg-amount">
        <MoneyInput className={amount.length > 9 ? "ap-input long" : "ap-input"} aria-label="Amount" placeholder="0" value={amount} onChange={setAmount} currency={currency} />
        <PickSelect label="Currency" className="ap-cur" value={currency} onChange={f.setCurrency} shown={currency}>
          {[...new Set([settings.defaultCurrency, ...CURRENCIES, currency].filter(Boolean))].map((c) => <option key={c}>{c}</option>)}
        </PickSelect>
      </div>
      {f.foreign && (
        <label className="ap-row"><span>Rate</span><input placeholder={`${settings.baseCurrency} per 1 ${currency}`} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
      )}
      <input className="lg-name" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was it?" enterKeyHint="done" autoComplete="off" />

      <div ref={catRow} className={allCats ? "ap-cats all" : "ap-cats"}>
        <div className="ap-catlist" role="radiogroup" aria-label="Category">
          {cats.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={c === category} className={c === category ? "ap-cat on" : "ap-cat"} onClick={() => { setCategory(c); setAllCats(false); }}>{c}</button>
          ))}
        </div>
        {!allCats && <button type="button" className="ap-cat more" data-nodirty hidden={short.more === 0} aria-label={`More categories, ${short.more} more`} onClick={() => setAllCats(true)}>More</button>}
      </div>

      {accounts.length > 0 && (
        <div className="ap-row"><span>Account</span>
          {f.someoneElsePaid ? <span>None</span> : (
            <PickSelect label="Account" value={accountId} onChange={setAccountId} shown={accountId ? nameOf(accountId, accounts, "Removed account") : "Pick an account"}>
              {!accountId && <option value="" disabled>Pick an account</option>}
              <AccountOptions accounts={accounts} />
            </PickSelect>
          )}
        </div>
      )}
      <div className="ap-row"><span>Date</span>
        <PickDate label="Date" value={date} onChange={setDate} />
      </div>
      {f.billable && f.card && f.nextCut && (
        <div className="ap-row"><span>Bill on next statement<small>{labelShort(f.nextCut)} statement, due {labelShort(dueFor(f.card, f.nextCut))}</small></span>
          <button type="button" className={`toggle ${f.nextBill ? "on" : ""}`} aria-pressed={f.nextBill} aria-label="Bill on next statement" onClick={() => f.setNextBill(!f.nextBill)}><i /></button></div>
      )}

      {trip && (
        <button type="button" className="lg-field" data-nodirty onClick={trip.open}>
          <span>Trip</span>
          <span className="lg-fval">{trip.name}<span className="lg-chev" aria-hidden="true"><NextIcon /></span></span>
        </button>
      )}
      {entry.kind !== "income" && (
        <>
          <button type="button" className="lg-field" data-nodirty aria-expanded={splitOpen} onClick={() => setSplitOpen(!splitOpen)}>
            <span>Split{split && entry.split && <small>yours {formatMinor(myShare(entry.amount, entry.split), entry.currency)}</small>}</span>
            <span className="lg-fval">{value}<span className={splitOpen ? "lg-chev down" : "lg-chev"} aria-hidden="true"><NextIcon /></span></span>
          </button>
          {splitOpen && (
            <div className="ap-panel">
              <span className="ap-lab">With</span>
              <div className="picks">
                {chips.map((n) => {
                  const on = hasName(names, n);
                  return <button key={n.toLowerCase()} type="button" className={on ? "pick on" : "pick"} aria-pressed={on} onClick={() => tap(n)}>{n}</button>;
                })}
              </div>
              <div className="addpick">
                <input aria-label="New person" placeholder="New person" enterKeyHint="done" value={newName} onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
                <button type="button" className="btn ghost sm" disabled={!newName.trim()} onClick={add}>Add</button>
              </div>
              {kept.length > 0 && <p className="mute small">Also in this split: {kept.map((k) => `${k.name} (removed)`).join(", ")}</p>}
              {split && (
                <>
                  <span className="ap-lab">Paid by</span>
                  <div className="picks" role="radiogroup" aria-label="Paid by">
                    {[["me", "Me"] as const, ...picks, ...kept.map((k) => [keptKey(k.id), `${k.name} (removed)`] as const)].map(([k, n]) => (
                      <button key={k} type="button" role="radio" aria-checked={k === paidBy} className={k === paidBy ? "pick on" : "pick"} onClick={() => f.pickPayer(k)}>{n}</button>
                    ))}
                  </div>
                  <span className="ap-lab">How</span>
                  <Segmented label="How" value={mode} options={modesFor(paidBy)} labels={MODE_LABEL} onChange={(m) => { setMode(m); setPaidBy(payerForMode(m, paidBy, names, kept)); }} />
                  {mode === "custom" && paidBy !== "me" && (
                    <label className="ap-row"><span>You owe</span><MoneyInput value={custom.me ?? ""} onChange={(v) => setCustom({ ...custom, me: v })} currency={currency} /></label>
                  )}
                  {mode === "custom" && picks.filter(([k]) => k !== paidBy).map(([k, n]) => (
                    <label className="ap-row" key={k}><span>{n} owes</span><MoneyInput value={custom[k] ?? ""} onChange={(v) => setCustom({ ...custom, [k]: v })} currency={currency} /></label>
                  ))}
                  {mode === "custom" && kept.filter((k) => keptKey(k.id) !== paidBy).map((k) => (
                    <label className="ap-row" key={k.id}><span>{k.name} owes<span className="tag">removed</span></span><MoneyInput value={custom[keptKey(k.id)] ?? ""} onChange={(v) => setCustom({ ...custom, [keptKey(k.id)]: v })} currency={currency} /></label>
                  ))}
                  {preview && (
                    <div className="ap-result" aria-live="polite">
                      {"error" in preview ? <p className="err">{preview.error}</p> : preview.lines.map((l, i) => <p key={i}>{l}</p>)}
                    </div>
                  )}
                  <button type="button" className="ap-link" onClick={() => { setSplit(false); setSplitOpen(false); }}>Remove the split</button>
                </>
              )}
            </div>
          )}
        </>
      )}
      {onRefund && (
        <button type="button" className="lg-field" data-nodirty onClick={onRefund}>
          <span>Refund<small>Money back from the shop</small></span>
          <span className="lg-chev" aria-hidden="true"><NextIcon /></span>
        </button>
      )}

      <div className="lg-bar">
        {f.error && <p className="err" role="alert">{f.error}</p>}
        <ConfirmButton danger label="Delete" ask={confirmLabel("delete", entry)} onConfirm={() => void f.remove()} />
        <button type="submit" className="btn">Save</button>
      </div>
    </form>
  );
}
