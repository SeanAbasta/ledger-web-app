import { useMemo, useState } from "react";
import { labelShort, today } from "../../data/dates";
import { formatMinor, parseMinor } from "../../data/money";
import type { Trip, TripItem } from "../../data/schema";
import { itemAsEntry } from "../../data/tripMath";
import { addTripItem } from "../../data/tripOps";
import { useLedger } from "../../ui/Ledger";
import { MoneyInput } from "../../ui/MoneyInput";
import { Sheet } from "../../ui/Sheet";
import { PickDate } from "../add/parts";
import { SheetHead } from "../cards/SheetHead";
import { EditExpense } from "../ledger/EditExpense";
import { accountLabel, type TravelData } from "./travelData";

/** A trip's expense, edited and refunded with the Ledger's own layout. It writes trip items, never entries. */
export function TripExpense({ trip, item, data, onDone }: { trip: Trip; item: TripItem; data: TravelData; onDone: () => void }) {
  const { changed } = useLedger();
  // The form's copy stays the same object while the item does, so typed changes are not read over.
  const entry = useMemo(() => itemAsEntry(item), [item.id, item.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const of = useMemo(() => ({ trip, item }), [trip, item]);
  const [refunding, setRefunding] = useState(false);
  const left = item.amount - data.items.filter((i) => i.refund && i.refundOf === item.id).reduce((n, r) => n + r.amount, 0);
  return (
    <>
      <EditExpense entry={entry} of={of} onDone={onDone} onRefund={left > 0 ? () => setRefunding(true) : undefined} />
      {refunding && (
        <Sheet locked onClose={() => setRefunding(false)}>
          <RefundForm item={item} left={left} account={accountLabel(data.accounts, item.accountId)} onCancel={() => setRefunding(false)} onSaved={() => { changed(); onDone(); }} />
        </Sheet>
      )}
    </>
  );
}

function RefundForm({ item, left, account, onCancel, onSaved }: { item: TripItem; left: number; account: string; onCancel: () => void; onSaved: () => void }) {
  const { store } = useLedger();
  const [amount, setAmount] = useState(() => formatMinor(left, item.currency).replace(/[^\d.]/g, ""));
  const [date, setDate] = useState(today());
  const [err, setErr] = useState("");
  async function save() {
    setErr("");
    const minor = parseMinor(amount, item.currency);
    if (!minor) return setErr("Enter a valid amount");
    if (minor > left) return setErr("That is more than is left to refund");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setErr("Pick a date");
    try {
      await addTripItem(store, { tripId: item.tripId, date, amount: minor, currency: item.currency, rate: item.rate, category: item.category, note: item.note ? `Refund: ${item.note}` : "Refund", accountId: item.accountId, refund: true, refundOf: item.id });
      onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not save"); }
  }
  return (
    <div className="lg-refund">
      <SheetHead title="Refund" onAction={onCancel} />
      <p className="mute">{item.note || item.category || "Expense"}, {labelShort(item.date)}, {formatMinor(item.amount, item.currency)} on {account}</p>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="ap-row"><span>Amount back</span><MoneyInput aria-label="Refund amount" value={amount} onChange={setAmount} currency={item.currency} /></label>
        <div className="ap-row"><span>Date</span><PickDate label="Date" value={date} onChange={setDate} /></div>
        <p className="mute small">When the credit is on your statement, type it on the Statements tab.</p>
        {err && <p className="err" role="alert">{err}</p>}
        <button type="submit" className="ap-savebtn lg-refundsave">Save refund</button>
      </form>
    </div>
  );
}
