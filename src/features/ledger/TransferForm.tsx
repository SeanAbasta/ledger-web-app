import { useEffect, useRef, useState } from "react";
import { listAll, nameOf } from "../../data/collections";
import { today } from "../../data/dates";
import { addEntry, deleteEntry, restoreEntry, updateEntry } from "../../data/months";
import { formatMinor, minorDigits, parseMinor } from "../../data/money";
import { isCard, type Account, type Entry } from "../../data/schema";
import { newTransfer, transferSources, transferTargets } from "../../data/transfers";
import type { SavedNote } from "../add/AddForm";
import { afterSave, savedLine } from "../add/afterSave";
import { MoneyInput } from "../../ui/MoneyInput";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { confirmLabel } from "../../ui/confirm";
import { useLedger } from "../../ui/Ledger";
import { UNDO_FAILED, useToast } from "../../ui/Toast";
import { useNumberPad } from "../../ui/amountEntry";
import { NumberPad } from "../../ui/NumberPad";
import { dayWord } from "../add/AddExpense";
import { AmountArea, PickDate, PickSelect, SaveButton, useTyping } from "../add/parts";
import { touchScreen } from "../add/useExpenseForm";
import type { TransferDraft } from "../add/draft";
import { isBlank } from "../add/unsaved";

const plain = (minor: number, cur: string) => formatMinor(minor, cur).replace(/[^\d.]/g, "");

/**
 * Edit a card payment or other transfer (pass `entry`): from, to, amount, date and note. Money stays in the
 * transfer's currency, so both ends list accounts in that currency. An account that was removed stays
 * selectable as "(removed)", so the form shows what is stored until it is changed.
 *
 * Without `entry` (the Add tab): a new transfer between two of my bank accounts in the same currency. Cards
 * are not offered (paying a card is the Pay button on Dashboard).
 */
export function TransferForm({ entry, accounts: given, onDone, onOpenSettings, draft, onDraft }: { entry?: Entry; accounts?: (Account & { deleted?: true })[]; onDone: (saved?: SavedNote) => void; onOpenSettings?: () => void; draft?: TransferDraft; onDraft?: (d?: TransferDraft) => void }) {
  const { show } = useToast();
  const d = entry ? undefined : draft;
  const { store, changed } = useLedger();
  const [loaded, setLoaded] = useState<(Account & { deleted?: true })[]>();
  const [from, setFrom] = useState(entry?.accountId ?? d?.from ?? "");
  const [to, setTo] = useState(entry?.toAccountId ?? d?.to ?? "");
  const [amount, setAmount] = useState(entry ? plain(entry.amount, entry.currency).replace(/\.00$/, "") : d?.amount ?? "");
  const [date, setDate] = useState(entry?.date ?? d?.date ?? today());
  const [note, setNote] = useState(entry?.note ?? d?.note ?? "");
  const [error, setError] = useState("");
  const pad = useNumberPad();
  const { typing, focusProps } = useTyping();
  const [noteOpen, setNoteOpen] = useState(false);
  // What is typed, for the Add tab to keep while another room is open.
  const reported = useRef("");
  useEffect(() => {
    if (entry || !onDraft) return;
    const fields: TransferDraft = { amount, note, date, from, to };
    const json = isBlank(fields) ? "" : JSON.stringify(fields);
    if (json === reported.current) return;
    reported.current = json;
    onDraft(json ? fields : undefined);
  });

  // The Add tab passes no accounts, so the form loads them (removed ones too, for names).
  useEffect(() => {
    if (given) return;
    void listAll(store, "accounts").then((a) => {
      setLoaded(a);
      const first = transferSources(a)[0];
      setFrom((x) => x || first?.id || "");
      setTo((x) => x || (first ? transferTargets(a, first.id)[0]?.id : undefined) || "");
    });
  }, [store, given]);

  const accounts = given ?? loaded ?? [];
  const creating = !entry;
  const currency = entry?.currency ?? accounts.find((a) => a.id === from)?.currency ?? "";
  const live = accounts.filter((a) => !a.deleted && a.currency === currency);
  // The stored account first when it is not a live choice (removed, or no record at all).
  const keep = (id: string, list: Account[]) => (id && !list.some((a) => a.id === id) ? [<option key={id} value={id}>{nameOf(id, accounts, "Removed account")}</option>] : []);
  const fromList = creating ? transferSources(accounts) : live.filter((a) => !isCard(a));
  const toList = creating ? transferTargets(accounts, from) : live.filter((a) => a.id !== from);
  const opts = (list: Account[]) => list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>);

  function pickFrom(id: string) {
    setFrom(id);
    // A new transfer's To must be another bank in the new From's currency.
    if (creating && !transferTargets(accounts, id).some((a) => a.id === to)) setTo(transferTargets(accounts, id)[0]?.id ?? "");
  }

  // A second Save while the first is still being written would add the entry twice.
  const saving = useRef(false);
  async function save() {
    if (saving.current) return;
    setError("");
    const minor = parseMinor(amount, currency);
    if (!minor) return setError("Enter a valid amount");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Pick a date");
    saving.current = true;
    try {
      if (entry) {
        await updateEntry(store, entry.date.slice(0, 7), entry.id, { amount: minor, date, accountId: from, toAccountId: to, note: note.trim() || undefined });
        changed();
        return onDone();
      }
      const made = await addEntry(store, newTransfer({ amount: minor, from: accounts.find((a) => a.id === from), to: accounts.find((a) => a.id === to), date, note }));
      changed();
      const t = today();
      const r = afterSave({ form: "transfer", amount, note, date, from, to }, t);
      setAmount(r.amount); setNote(r.note); setDate(r.date);
      onDone({ date, message: savedLine({ note, category: "Transfer", amount: minor, currency, date, today: t }), undo: () => deleteEntry(store, made.date.slice(0, 7), made.id), draft: { kind: "Transfer", fields: { amount, note, date, from, to } } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      saving.current = false;
    }
  }

  async function remove() {
    if (!entry) return;
    await deleteEntry(store, entry.date.slice(0, 7), entry.id);
    changed();
    onDone();
    show({ message: `Deleted: ${entry.note || entry.category || "Transfer"} ${formatMinor(entry.amount, entry.currency)}`, undo: async () => { await restoreEntry(store, entry.date.slice(0, 7), entry.id); }, failed: UNDO_FAILED.delete });
  }

  if (creating && loaded && fromList.length === 0) {
    return (
      <div className="transferhint">
        <p className="mute">Add another bank account in Settings. A transfer moves money between two bank accounts in the same currency.</p>
        {onOpenSettings && <button type="button" className="btn ghost sm" onClick={onOpenSettings}>Open Settings</button>}
      </div>
    );
  }

  const toCards = toList.filter(isCard);
  const toBanks = toList.filter((a) => !isCard(a));
  const toOptions = (
    <>
      {keep(to, toList)}
      {toCards.length > 0 && toBanks.length > 0
        ? <><optgroup label="Credit cards">{opts(toCards)}</optgroup><optgroup label="Bank accounts">{opts(toBanks)}</optgroup></>
        : opts(toList)}
    </>
  );

  // The Add tab's screen. The form below it edits one that is already saved.
  if (creating) {
    const minor = parseMinor(amount, currency);
    const name = (id: string) => (id ? nameOf(id, accounts, "Removed account") : "Pick an account");
    return (
      <form className={`addpad transfer${amount ? "" : " blank"}${typing && pad && touchScreen() ? " typing" : ""}`} {...focusProps} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <AmountArea pad={pad} value={amount} onChange={setAmount} currency={currency || "PHP"} cursor={!typing} />
        <div className="ap-row from"><span>From</span>
          <PickSelect label="From" value={from} onChange={pickFrom} shown={name(from)}>{keep(from, fromList)}{opts(fromList)}</PickSelect></div>
        <div className="ap-row"><span>To</span>
          <PickSelect label="To" value={to} onChange={setTo} shown={name(to)}>{toOptions}</PickSelect></div>
        {(noteOpen || note) && (
          <input className={`ap-name${note ? " typed" : ""}`} aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" autoFocus={noteOpen} onFocus={() => setNoteOpen(true)} enterKeyHint="done" autoComplete="off"
            onKeyDown={(e) => { if (e.key === "Enter" && touchScreen()) { e.preventDefault(); e.currentTarget.blur(); } }} />
        )}
        <div className="ap-second">
          <PickDate label="Date" value={date} onChange={setDate} shown={dayWord(date)} />
          {!noteOpen && !note && <button type="button" className="ap-link end" onClick={() => setNoteOpen(true)}>Add a note</button>}
        </div>
        {pad && <NumberPad value={amount} onChange={setAmount} decimals={minorDigits(currency || "PHP")} onEnter={() => void save()} />}
        <SaveButton ready={!!minor} error={error} />
      </form>
    );
  }

  const name = (id: string) => nameOf(id, accounts, "Removed account");
  return (
    <form className="lg-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="lg-amount">
        <MoneyInput className={amount.length > 9 ? "ap-input long" : "ap-input"} aria-label="Amount" value={amount} onChange={setAmount} currency={currency} />
        <span className="ap-cur">{currency}</span>
      </div>
      <div className="ap-row"><span>From</span>
        <PickSelect label="From" value={from} onChange={pickFrom} shown={name(from)}>{keep(from, fromList)}{opts(fromList)}</PickSelect></div>
      <div className="ap-row"><span>To</span>
        <PickSelect label="To" value={to} onChange={setTo} shown={name(to)}>{toOptions}</PickSelect></div>
      <div className="ap-row"><span>Date</span>
        <PickDate label="Date" value={date} onChange={setDate} /></div>
      <label className="ap-row"><span>Note</span><input className="lg-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></label>
      <p className="mute small">Not counted as spending.</p>
      <div className="lg-bar">
        {error && <p className="err" role="alert">{error}</p>}
        {entry && <ConfirmButton danger label="Delete" ask={confirmLabel("delete", entry)} onConfirm={() => void remove()} />}
        <button type="submit" className="btn">Save</button>
      </div>
    </form>
  );
}
