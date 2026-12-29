import { useEffect, useRef, useState } from "react";
import { labelShort } from "../../data/dates";
import { formatMinor, parseMinor } from "../../data/money";
import { NO_ACCOUNT } from "../../data/summary";
import type { Trip, TripItem } from "../../data/schema";
import { baseOf, isFinal, needsFigure, statementOrder } from "../../data/tripMath";
import { updateTripItem } from "../../data/tripOps";
import { useLedger } from "../../ui/Ledger";
import { MoneyInput } from "../../ui/MoneyInput";
import { accountLabel, type TravelData } from "./travelData";

/**
 * The statement step, every card on one screen. Each foreign expense has one field for the amount the
 * statement shows (the foreign fee is already inside that figure). Typing it makes the expense final;
 * clearing it makes it an estimate again. Return moves to the next field.
 */
export function Statement({ trip, data, items, card, locked }: { trip: Trip; data: TravelData; items: TripItem[]; card?: string; locked: boolean }) {
  const wanted = useRef<HTMLElement>(null);
  useEffect(() => { wanted.current?.scrollIntoView({ block: "start" }); }, [card]);
  if (!items.length) return <p className="mute tripnone">No expenses yet</p>;
  const cards = [...new Set(items.map((i) => i.accountId ?? NO_ACCOUNT))];
  return (
    <>
      {cards.map((id) => (
        <section key={id} ref={id === card ? wanted : undefined} className="stmtcard">
          <CardStatement trip={trip} data={data} items={items.filter((i) => (i.accountId ?? NO_ACCOUNT) === id)} card={id} locked={locked} />
        </section>
      ))}
    </>
  );
}

function CardStatement({ trip, data, items, card, locked }: { trip: Trip; data: TravelData; items: TripItem[]; card: string; locked: boolean }) {
  const base = data.base;
  const name = accountLabel(data.accounts, card === NO_ACCOUNT ? undefined : card);
  const list = useRef<HTMLDivElement>(null);
  const ordered = [...items].sort(statementOrder);
  const need = ordered.filter((i) => needsFigure(i, base));
  const done = ordered.filter((i) => isFinal(i, base)).length;
  const lines = ordered.reduce((n, i) => n + (baseOf(i, trip, base) ?? 0) * (i.refund ? -1 : 1), 0);
  const [total, setTotal] = useState("");
  const typed = parseMinor(total, base);
  const diff = typed ? typed - lines : undefined;

  const next = (from: HTMLInputElement) => {
    const inputs = [...(list.current?.querySelectorAll<HTMLInputElement>("input.stmt") ?? [])];
    const at = inputs.indexOf(from);
    inputs[at + 1]?.focus();
  };
  const word = base === "PHP" ? "peso" : base;

  return (
    <>
      <h2 className="seth">{name}<span aria-live="polite">{need.length ? `${done} of ${ordered.length} done` : `All in ${base}`}</span></h2>
      {need.length > 0 && <p className="mute tripintro">Type the {word} amount your statement shows.</p>}
      <fieldset className="plain" disabled={locked}>
        <div ref={list}>
          {ordered.map((i) => <StatementRow key={i.id} item={i} trip={trip} base={base} onNext={next} />)}
        </div>
        {need.length > 0 && (
          <label className="setf stmttotal"><span className="m">Statement total<small>Checks the amounts above</small></span>
            <MoneyInput value={total} onChange={setTotal} currency={base} placeholder="Optional"
              onBlur={() => { if (typed) setTotal(formatMinor(typed, base).replace(/[^\d.]/g, "")); }} />
          </label>
        )}
      </fieldset>
      {diff !== undefined && (
        <p className="mute stmtresult" aria-live="polite">
          {diff === 0 ? `Matches the lines: ${formatMinor(lines, base)}.` : `The statement is ${formatMinor(Math.abs(diff), base)} ${diff > 0 ? "more" : "less"} than the lines (${formatMinor(lines, base)}).`}
          {diff !== 0 && done < need.length ? " Some lines are still estimates." : ""}
        </p>
      )}
    </>
  );
}

function StatementRow({ item, trip, base, onNext }: { item: TripItem; trip: Trip; base: string; onNext: (from: HTMLInputElement) => void }) {
  const { store, changed } = useLedger();
  const needs = needsFigure(item, base);
  const est = baseOf({ ...item, final: undefined }, trip, base);
  const [val, setVal] = useState(item.final !== undefined ? formatMinor(item.final, base).replace(/[^\d.]/g, "") : "");
  const [err, setErr] = useState("");
  // Tapping anywhere on the line (not only the narrow field) puts the cursor in the field.
  const Root = needs ? "label" : "div";

  async function commit() {
    setErr("");
    const minor = val.trim() ? parseMinor(val, base) : undefined;
    if (val.trim() && !minor) return setErr("Enter an amount");
    // Once left, the field reads as money: 985 becomes 985.00.
    if (minor) setVal(formatMinor(minor, base).replace(/[^\d.]/g, ""));
    if (minor === (item.final ?? undefined)) return;
    try {
      await updateTripItem(store, item.id, { final: minor ?? undefined });
      changed();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not save"); }
  }

  const fmt = (n: number) => formatMinor(n, base);
  const foreign = formatMinor(item.amount, item.currency);
  return (
    <Root className="setf">
      <span className="m">
        {item.note || item.category || "Expense"}{item.refund && " (refund)"}
        <small>{labelShort(item.date)}, {foreign}{needs && item.final !== undefined && est !== undefined ? `, about ${fmt(est)}` : ""}</small>
        {err && <small className="err" role="alert">{err}</small>}
      </span>
      {needs ? (
        <>
          {item.final !== undefined && <span className="visually-hidden">final</span>}
          <MoneyInput className="stmt" aria-label={`${item.refund ? "Credit" : "Statement amount"} in ${base} for ${item.note || item.category || "expense"}, ${labelShort(item.date)}`} placeholder={est !== undefined ? formatMinor(est, base).replace(/[^\d.,]/g, "") : base}
            value={val} onChange={setVal} currency={base} enterKeyHint="next" onBlur={() => void commit()}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void commit(); onNext(e.currentTarget); } }} />
        </>
      ) : <span className="mute">in {base}</span>}
    </Root>
  );
}
