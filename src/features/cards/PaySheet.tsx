import { PickDate } from "../add/parts";
import { useState } from "react";
import { upsert } from "../../data/collections";
import type { CardStatus } from "../../data/cards";
import { labelShort, today } from "../../data/dates";
import { startAccount } from "../../data/defaults";
import { formatMinor, parseMinor } from "../../data/money";
import { addEntry } from "../../data/months";
import type { Account, Defaults } from "../../data/schema";
import { useLedger } from "../../ui/Ledger";
import { loadLastUsed, rememberUsed } from "../../ui/lastUsed";
import { MoneyInput } from "../../ui/MoneyInput";
import { Sheet } from "../../ui/Sheet";
import { SheetHead } from "./SheetHead";

const plain = (minor: number, cur: string) => formatMinor(minor, cur).replace(/[^\d.]/g, "");
type Choice = "statement" | "all" | "other";

/** Pay the statement, everything or another amount from a bank account, or pay ahead. */
export function PaySheet({ card, st, banks, defaultBank, defaults, onClose }: {
  card: Account; st: CardStatus; banks: Account[]; defaultBank?: string; defaults?: Defaults; onClose: () => void;
}) {
  const { store, changed } = useLedger();
  const cur = card.currency;
  const payFrom = banks.filter((b) => b.currency === cur); // a bill is paid in the card's currency
  const payAll = st.remaining + st.unbilled;
  const amountFor = (c: Choice) => (c === "statement" ? plain(st.remaining, cur) : c === "all" ? plain(payAll, cur) : "");
  const first: Choice = st.remaining ? "statement" : st.unbilled > 0 ? "all" : "other";
  const [choice, setChoice] = useState<Choice>(first);
  const [amount, setAmount] = useState(() => amountFor(first));
  // "Card payments from" (or the last used), else the salary account, else the first bank.
  const [from, setFrom] = useState(() => startAccount("cardPayment", defaults, loadLastUsed(), payFrom) || (payFrom.some((b) => b.id === defaultBank) ? defaultBank! : payFrom[0]?.id ?? ""));
  const [date, setDate] = useState(today());
  const [error, setError] = useState("");
  const minor = parseMinor(amount, cur);

  function pick(c: Choice) {
    setChoice(c);
    setAmount(amountFor(c));
  }

  async function pay() {
    setError("");
    if (!minor) return setError("Enter a valid amount");
    if (!from) return setError("Pick the account it is paid from");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Pick a date");
    try {
      await addEntry(store, { kind: "transfer", date, amount: minor, currency: cur, category: "Card payment", accountId: from, toAccountId: card.id });
      rememberUsed({ cardPayment: from });
      onClose();
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  }

  const option = (c: Choice, label: string, sub: string) => (
    <button type="button" role="radio" aria-checked={choice === c} className={choice === c ? "paychip on" : "paychip"} onClick={() => pick(c)}>{label}<small>{sub}</small></button>
  );

  return (
    <Sheet locked onClose={onClose}>
      <SheetHead title={`${st.remaining ? "Pay" : "Pay ahead on"} ${card.name}`} onAction={onClose} />
      {payFrom.length ? (
        <form className="v3form" onSubmit={(e) => { e.preventDefault(); void pay(); }}>
          {(st.remaining > 0 || st.unbilled > 0) && (
            <div className="paychips" role="radiogroup" aria-label="How much">
              {st.remaining > 0 && option("statement", "Statement", formatMinor(st.remaining, cur))}
              {st.unbilled > 0 && option("all", "Everything", formatMinor(payAll, cur))}
              {option("other", "Other", "Type it")}
            </div>
          )}
          {choice === "other" && <label className="field"><b>Amount</b><MoneyInput aria-label="Payment amount" value={amount} onChange={setAmount} currency={cur} /></label>}
          <label className="field"><b>From</b>
            <select value={from} onChange={(e) => setFrom(e.target.value)}>{payFrom.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <div className="field"><b>Date</b><PickDate label="Date" value={date} onChange={setDate} /></div>
          <p className="v3note">{st.remaining ? "" : "Goes toward the next statement. "}Moves money from your bank to the card. It is not counted as spending.</p>
          {error && <p className="err" role="alert">{error}</p>}
          <button type="submit" className="btn wide">{minor ? `Record ${formatMinor(minor, cur)}` : "Record"}</button>
        </form>
      ) : (
        <p className="v3note">Add a {cur} bank account in Settings to pay from.</p>
      )}
    </Sheet>
  );
}

/** Change one statement's due date, or go back to the usual one. */
export function DueSheet({ card, st, onClose }: { card: Account; st: CardStatus; onClose: () => void }) {
  const { store, changed } = useLedger();
  const [due, setDue] = useState(st.due);
  const [error, setError] = useState("");
  const moved = !!card.dueOverrides?.[st.cutoff];

  async function save(value?: string) {
    setError("");
    if (value !== undefined && !(/^\d{4}-\d{2}-\d{2}$/.test(value) && value >= st.cutoff)) return setError("Pick a date after the cut-off");
    const dueOverrides = { ...card.dueOverrides };
    if (value === undefined) delete dueOverrides[st.cutoff];
    else dueOverrides[st.cutoff] = value;
    await upsert(store, "accounts", { ...card, dueOverrides });
    onClose();
    changed();
  }

  return (
    <Sheet locked onClose={onClose}>
      <SheetHead title="Due date" onAction={onClose} />
      <p className="v3note">For the {labelShort(st.cutoff)} statement only.</p>
      <form className="v3form" onSubmit={(e) => { e.preventDefault(); void save(due); }}>
        <div className="field"><b>Due</b><PickDate label="Due" value={due} onChange={setDue} /></div>
        {error && <p className="err" role="alert">{error}</p>}
        {moved && <button type="button" className="btn ghost wide" onClick={() => void save(undefined)}>Use the usual date</button>}
        <button type="submit" className="btn wide">Save</button>
      </form>
    </Sheet>
  );
}
