import { useEffect, useRef, useState } from "react";
import { getSettings, listAll, nameOf } from "../../data/collections";
import { startAccount } from "../../data/defaults";
import { today } from "../../data/dates";
import { addEntry, deleteEntry, restoreEntry, updateEntry } from "../../data/months";
import { formatMinor, minorDigits, parseMinor } from "../../data/money";
import { incomeAccounts, newIncome, SIDE_INCOME } from "../../data/sideIncome";
import { monthOf, type Account, type Entry } from "../../data/schema";
import { MoneyInput } from "../../ui/MoneyInput";
import { CategoryChips } from "../../ui/CategoryChips";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { confirmLabel } from "../../ui/confirm";
import { useLedger } from "../../ui/Ledger";
import { UNDO_FAILED, useToast } from "../../ui/Toast";
import { categoryChips } from "../../ui/categoryChipList";
import { useNumberPad } from "../../ui/amountEntry";
import { NumberPad } from "../../ui/NumberPad";
import { dayWord } from "./AddExpense";
import { AmountArea, openSelect, PickDate, PickSelect, SaveButton, useTyping } from "./parts";
import { touchScreen } from "./useExpenseForm";
import type { IncomeDraft } from "./draft";
import { isBlank } from "./unsaved";
import { loadLastUsed, rememberUsed } from "../../ui/lastUsed";
import type { SavedNote } from "./AddForm";
import { afterSave, savedLine } from "./afterSave";

const plain = (minor: number, cur: string) => formatMinor(minor, cur).replace(/[^\d.]/g, "");

/**
 * New one-off income from another source (a gift, interest, a sale), or edit one (pass `entry`). Paid into
 * a bank account, in that account's currency. Salary is set from Overview, never here.
 */
export function IncomeForm({ entry, onDone, draft, onDraft }: { entry?: Entry; onDone?: (saved?: SavedNote) => void; draft?: IncomeDraft; onDraft?: (d?: IncomeDraft) => void }) {
  const { show } = useToast();
  const d = entry ? undefined : draft;
  const { store, changed } = useLedger();
  const [base, setBase] = useState("PHP");
  const [all, setAll] = useState<(Account & { deleted?: true })[]>([]);
  const [amount, setAmount] = useState(entry ? plain(entry.amount, entry.currency) : d?.amount ?? "");
  const [category, setCategory] = useState(entry?.category ?? d?.category ?? SIDE_INCOME[0]);
  const [note, setNote] = useState(entry?.note ?? d?.note ?? "");
  const [date, setDate] = useState(entry?.date ?? d?.date ?? today());
  const [accountId, setAccountId] = useState(entry?.accountId ?? d?.accountId ?? "");
  const [error, setError] = useState("");
  const pad = useNumberPad();
  const { typing, focusProps } = useTyping();
  // What is typed, for the Add tab to keep while another room is open.
  const reported = useRef("");
  useEffect(() => {
    if (entry || !onDraft) return;
    const fields: IncomeDraft = { amount, note, date, accountId, category };
    const json = isBlank(fields) ? "" : JSON.stringify(fields);
    if (json === reported.current) return;
    reported.current = json;
    onDraft(json ? fields : undefined);
  });

  useEffect(() => {
    (async () => {
      const [s, a] = await Promise.all([getSettings(store), listAll(store, "accounts")]);
      setBase(s.baseCurrency);
      setAll(a);
      if (!entry) {
        const banks = incomeAccounts(a);
        setAccountId((x) => x || startAccount("income", s.defaults, loadLastUsed(), banks) || banks[0]?.id || "");
      }
    })();
  }, [store, entry]);

  const banks = incomeAccounts(all);
  const account = all.find((a) => a.id === accountId);
  const currency = account?.currency ?? entry?.currency ?? base;
  // An edited entry's account that was removed stays listed until it is changed.
  const kept = accountId && !banks.some((a) => a.id === accountId) ? accountId : "";

  // A second Save while the first is still being written would add the entry twice.
  const saving = useRef(false);
  async function save() {
    if (saving.current) return;
    saving.current = true;
    setError("");
    try {
      const minor = parseMinor(amount, currency);
      if (!minor) return setError("Enter a valid amount");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Pick a date");
      if (banks.length > 0 && !accountId) return setError("Pick an account");
      const input = newIncome({ amount: minor, category, note, date, account, base });
      if (entry) {
        // A removed account keeps its entry's currency and rate as stored.
        await updateEntry(store, monthOf(entry.date), entry.id, account ? input : { ...input, currency: entry.currency, rate: entry.rate, accountId: entry.accountId });
        changed();
        return onDone?.();
      }
      const made = await addEntry(store, input);
      changed();
      rememberUsed({ income: accountId });
      const t = today();
      const r = afterSave({ form: "income", amount, note, date, accountId, category }, t);
      setAmount(r.amount); setNote(r.note); setDate(r.date);
      onDone?.({ date, message: savedLine({ note, category, amount: minor, currency, date, today: t }), undo: () => deleteEntry(store, monthOf(made.date), made.id), draft: { kind: "Income", fields: { amount, note, date, accountId, category } } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      saving.current = false;
    }
  }

  async function remove() {
    if (!entry) return;
    await deleteEntry(store, monthOf(entry.date), entry.id);
    changed();
    onDone?.();
    show({ message: `Deleted: ${entry.note || entry.category || "Income"} ${formatMinor(entry.amount, entry.currency)}`, undo: async () => { await restoreEntry(store, monthOf(entry.date), entry.id); }, failed: UNDO_FAILED.delete });
  }

  // The Add tab's screen. The form below it edits one that is already saved.
  if (!entry) {
    const minor = parseMinor(amount, currency);
    const needsPick = banks.length > 0 && !accountId;
    return (
      <form className={`addpad income${amount ? "" : " blank"}${typing && pad && touchScreen() ? " typing" : ""}`} {...focusProps} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <AmountArea pad={pad} value={amount} onChange={setAmount} currency={currency} cursor={!typing} />
        <input className={`ap-name${note ? " typed" : ""}`} aria-label="Name" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was it?" enterKeyHint="done" autoComplete="off"
          onKeyDown={(e) => { if (e.key === "Enter" && touchScreen()) { e.preventDefault(); e.currentTarget.blur(); } }} />
        <div className="ap-catwrap" role="radiogroup" aria-label="Category">
          {categoryChips(SIDE_INCOME, category).map((c) => (
            <button key={c} type="button" role="radio" aria-checked={c === category} className={c === category ? "ap-cat on" : "ap-cat"} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>
        <div className="ap-second">
          {banks.length > 0 && (
            <PickSelect id="ap-account" label="Paid into" value={accountId} onChange={setAccountId} className={needsPick && minor ? "missing" : undefined}
              shown={account ? `Into ${account.name}` : "Pick an account"}>
              {!accountId && <option value="" disabled>Pick an account</option>}
              {banks.map((a) => <option key={a.id} value={a.id}>{a.name}{a.currency !== base ? ` (${a.currency})` : ""}</option>)}
            </PickSelect>
          )}
          <PickDate label="Date" value={date} onChange={setDate} shown={dayWord(date)} />
        </div>
        {pad && <NumberPad value={amount} onChange={setAmount} decimals={minorDigits(currency)} onEnter={() => void save()} />}
        <SaveButton ready={!!minor} fix={minor && needsPick ? { label: "Pick an account to save", go: () => openSelect("ap-account") } : undefined} error={error} />
      </form>
    );
  }

  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="amt">
        <MoneyInput aria-label="Amount" placeholder="0.00" value={amount} onChange={setAmount} currency={currency} />
        <span className="cur mute">{currency}</span>
      </div>
      <div className="field stack"><b>Category</b><CategoryChips list={SIDE_INCOME} value={category} onChange={setCategory} /></div>
      <label className="field stack"><b>Note</b><input className="notefield" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was it?" /></label>
      <div className="field"><b>Date</b><PickDate label="Date" value={date} onChange={setDate} /></div>
      {(banks.length > 0 || kept) && (
        <label className="field"><b>Paid into</b>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {!accountId && <option value="" disabled>Pick an account</option>}
            {kept && <option value={kept}>{nameOf(kept, all, "Removed account")}</option>}
            {banks.map((a) => <option key={a.id} value={a.id}>{a.name}{a.currency !== base ? ` (${a.currency})` : ""}</option>)}
          </select></label>
      )}
      <p className="mute small">Money from other sources. Salary is set from Overview, in Salary.</p>
      {error && <p className="err" role="alert">{error}</p>}
      <div className="actions">
        {entry && <ConfirmButton danger label="Delete" ask={confirmLabel("delete", entry)} onConfirm={() => void remove()} />}
        <button type="submit" className="btn">Save</button>
      </div>
    </form>
  );
}
