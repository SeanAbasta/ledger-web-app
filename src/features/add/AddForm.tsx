import { PickDate } from "./parts";
import { cutoffFor, dueFor } from "../../data/cards";
import { CURRENCIES } from "../../data/currencies";
import { labelShort } from "../../data/dates";
import { hasName, keptKey, payerForMode } from "../../data/splitForm";
import { MoneyInput } from "../../ui/MoneyInput";
import { Segmented } from "../../ui/Segmented";
import { AccountOptions } from "../../ui/AccountOptions";
import { MODE_LABEL } from "../../ui/splitLabels";
import { CategoryChips } from "../../ui/CategoryChips";
import { modesFor } from "./splitPreview";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { confirmLabel } from "../../ui/confirm";
import { useKeyboardInset } from "../../ui/useKeyboardInset";
import { touchScreen, useExpenseForm, type ExpenseFormProps } from "./useExpenseForm";

export type { SavedNote } from "./useExpenseForm";

/**
 * Edit an expense (pass `entry`).
 * With `trip` the same form fills a trip's expenses instead: it writes trip items (never entries), starts on
 * the trip's account, date and rate, and has no Bill on next statement.
 *
 * This is the sheet form (edit, refund of a plan, trip expenses). The Add tab's own screen is AddExpense.tsx.
 */
export function AddForm(props: ExpenseFormProps) {
  const {
    entry, catSource, settings, accounts, amount, setAmount, currency, setCurrency, rate, setRate, category, setCategory, note, setNote, date, setDate, accountId, setAccountId, startAcct, startCat, nextBill, setNextBill, split, setSplit, paidBy, setPaidBy, mode, setMode, names, newName, setNewName, custom, setCustom, kept, error, foreign, someoneElsePaid, card, validDate, billable, nextCut, save, remove, picks, chips, tap, pickPayer, preview, add, 
  } = useExpenseForm(props);
  // A new trip expense: Save rides above the tab bar, and on the keyboard while typing.
  useKeyboardInset(!entry);
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {/* Two groups: one column on phones and in sheets; on a wide Add tab, left then right. */}
      <div className="slip-l">
      <div className="amt">
        <MoneyInput aria-label="Amount" placeholder="0.00" value={amount} onChange={setAmount} currency={currency || settings.defaultCurrency} autoFocus={!entry} />
        <select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          {[...new Set([settings.defaultCurrency, ...CURRENCIES, currency].filter(Boolean))].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {foreign && (
        <label className="field"><b>Rate</b><input placeholder={`${settings.baseCurrency} per 1 ${currency}`} inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
      )}
      {/* Order: amount, again, note, category, account and when, split, then repeats. Save stays in view. */}
      {/* Note comes before Category now, so on a touch screen Return closes the keyboard instead of saving
          before a category is picked. With a keyboard and mouse, and in an edit sheet, Return saves. */}
      <label className="field stack"><b>Note</b><input className="notefield" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was it?" enterKeyHint={entry ? undefined : "done"}
        onKeyDown={(e) => { if (!entry && e.key === "Enter" && touchScreen()) { e.preventDefault(); e.currentTarget.blur(); } }} /></label>
      <div className="field stack"><b>Category{!entry && (catSource && category === catSource.name ? <span className="catfrom">{category}, {catSource.from}</span> : category === startCat.name && startCat.from && <span className="catfrom">{category}, {startCat.from}</span>)}</b><CategoryChips list={settings.categories} value={category} onChange={setCategory} compact={!entry} /></div>
      </div>
      <div className="slip-r">
      {/* Account and When share a row, each with its own caption. */}
      <div className="field pair">
        {accounts.length > 0 && (
          <label><b>Account{!entry && !someoneElsePaid && accountId && accountId === startAcct.id && <span className="tag">{startAcct.from}</span>}</b>
            {/* Someone else paid: only None. The picked account is kept in state and comes back if I paid after all. */}
            <select value={someoneElsePaid ? "" : accountId} onChange={(e) => setAccountId(e.target.value)}>
              {someoneElsePaid ? <option value="">None</option> : <>{!accountId && <option value="" disabled>Pick an account</option>}<AccountOptions accounts={accounts} /></>}
            </select></label>
        )}
        <div><b>When{card && validDate && cutoffFor(card, date) === date && <span className="tag">statement day</span>}</b><PickDate label="When" value={date} onChange={setDate} /></div>
      </div>

      {billable && card && nextCut && (
        <div className="field"><b>Bill on next statement<span className="mute small sub">{labelShort(nextCut)} statement, due {labelShort(dueFor(card, nextCut))}</span></b>
          <button type="button" className={`toggle ${nextBill ? "on" : ""}`} aria-pressed={nextBill} aria-label="Bill on next statement" onClick={() => setNextBill(!nextBill)}><i /></button></div>
      )}

      {entry?.kind !== "income" && (
        <div className="field"><b>Split</b>
          <button type="button" className={`toggle ${split ? "on" : ""}`} aria-pressed={split} aria-label="Split" onClick={() => setSplit(!split)}><i /></button></div>
      )}
      {split && entry?.kind !== "income" && (
        <>
          <div className="field stack"><b>People</b>
            {chips.length > 0 ? (
              <div className="picks">{chips.map((n) => {
                const on = hasName(names, n);
                return <button key={n.toLowerCase()} type="button" className={on ? "pick on" : "pick"} aria-pressed={on} onClick={() => tap(n)}>{n}</button>;
              })}</div>
            ) : <span className="mute small">Add the people you split with</span>}
            <div className="addpick">
              <input aria-label="New person" placeholder="New person" enterKeyHint="done" value={newName} onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
              <button type="button" className="btn ghost sm" disabled={!newName.trim()} onClick={add}>Add</button>
            </div></div>
          {kept.length > 0 && (
            <div className="field"><b>Also in this split</b>
              <span className="kept">{kept.map((k) => <span key={k.id}>{k.name}<span className="tag">removed</span></span>)}</span></div>
          )}
          <div className="field stack"><b>Paid by</b>
            <div className="picks" role="radiogroup" aria-label="Paid by">
              {[["me", "Me"] as const, ...picks, ...kept.map((k) => [keptKey(k.id), `${k.name} (removed)`] as const)].map(([k, n]) => (
                <button key={k} type="button" role="radio" aria-checked={k === paidBy} className={k === paidBy ? "pick on" : "pick"} onClick={() => pickPayer(k)}>{n}</button>
              ))}
            </div></div>
          {/* Only the modes that fit who paid: Even, They owe, Custom when I paid; Even, I owe, Custom when someone else did. */}
          <div className="field"><b>Mode</b><Segmented label="Mode" value={mode} options={modesFor(paidBy)} labels={MODE_LABEL} onChange={(m) => { setMode(m); setPaidBy(payerForMode(m, paidBy, names, kept)); }} /></div>
          {/* Custom: what each person owes the payer. When someone else paid, my own share too; the payer owes nothing. */}
          {mode === "custom" && paidBy !== "me" && (
            <label className="field"><b>You owe</b><MoneyInput value={custom.me ?? ""} onChange={(v) => setCustom({ ...custom, me: v })} currency={currency} /></label>
          )}
          {mode === "custom" && picks.filter(([k]) => k !== paidBy).map(([k, n]) => (
            <label className="field" key={k}><b>{n} owes</b><MoneyInput value={custom[k] ?? ""} onChange={(v) => setCustom({ ...custom, [k]: v })} currency={currency} /></label>
          ))}
          {mode === "custom" && kept.filter((k) => keptKey(k.id) !== paidBy).map((k) => (
            <label className="field" key={k.id}><b>{k.name} owes<span className="tag">removed</span></b><MoneyInput value={custom[keptKey(k.id)] ?? ""} onChange={(v) => setCustom({ ...custom, [keptKey(k.id)]: v })} currency={currency} /></label>
          ))}
          {preview && (
            <div className="splitpreview" aria-live="polite">
              {"error" in preview ? <p className="err">{preview.error}</p> : preview.lines.map((l, i) => <p key={i}>{l}</p>)}
            </div>
          )}
        </>
      )}

      {entry ? (
        <>
          {error && <p className="err" role="alert">{error}</p>}
          <div className="actions">
            <ConfirmButton danger label="Delete" ask={confirmLabel("delete", entry)} onConfirm={() => void remove()} />
            <button type="submit" className="btn">Save</button>
          </div>
        </>
      ) : (
        // The Add tab's Save bar: always in view above the tab bar (and on the keyboard), its error just above the button.
        <div className="savebar">
          {error && <p className="err" role="alert">{error}</p>}
          <button type="submit" className="btn">Save</button>
        </div>
      )}
      </div>
    </form>
  );
}
