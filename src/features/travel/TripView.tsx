import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { labelDay, labelShort, today } from "../../data/dates";
import { formatMinor } from "../../data/money";
import type { Trip, TripItem } from "../../data/schema";
import { baseOf, concludedByCard, concludePlan, concludedTotals, concludeSummary, isFinal, tripEnd, tripPhase, tripTotals, waitingText } from "../../data/tripMath";
import { concludeTrip, deleteTrip, deleteTripItem, restoreTrip, restoreTripItems, undoConclude } from "../../data/tripOps";
import { categoryTone } from "../../ui/categoryColor";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { CheckIcon, NextIcon, PrevIcon } from "../../ui/icons";
import { useLedger } from "../../ui/Ledger";
import { Segmented } from "../../ui/Segmented";
import { Dock, Sheet } from "../../ui/Sheet";
import { SheetHead } from "../cards/SheetHead";
import { UNDO_FAILED, useToast } from "../../ui/Toast";
import { newestFirst } from "../../data/rules";
import { myShare } from "../../data/splits";
import { TripExpense } from "./TripExpense";
import { Statement } from "./Statement";
import { TripTop } from "./TripHeader";
import { accountLabel, type TravelData } from "./travelData";

const TABS = ["Expenses", "Statements", "Summary"] as const;
type Tab = (typeof TABS)[number];
// The view is remembered per trip on this device, so a different trip never opens on Summary by accident.
const keyOf = (tripId: string) => `ledger.trip.${tripId}`;
function loadTab(tripId: string): Tab {
  try {
    const v = globalThis.localStorage?.getItem(keyOf(tripId));
    return (TABS as readonly string[]).includes(v ?? "") ? (v as Tab) : "Expenses";
  } catch { return "Expenses"; }
}
function saveTab(tripId: string, v: Tab) {
  try { globalThis.localStorage?.setItem(keyOf(tripId), v); } catch { /* storage blocked: the choice lasts until reload */ }
}

/** One trip: spent first, then its expenses, statements and summary. A finished trip is a record. */
export function TripView({ trip, data, wide, when, locked, editing, onItem, onCloseItem, onItemDone, asks, paneRef, onBack, onAdd, onEdit, onDeleted, onShowInLedger }: {
  trip: Trip; data: TravelData; wide: boolean; when: ReactNode; locked: boolean;
  /** The expense being edited: it takes the right side on a computer. */
  editing?: TripItem; onItem: (id: string) => void; onCloseItem: () => void;
  /** The edit was saved or deleted; `asks` is "Discard changes?" while a way out is held. */
  onItemDone: () => void; asks: ReactNode; paneRef: (el: HTMLElement | null) => void;
  onBack: () => void; onAdd: () => void; onEdit: () => void; onDeleted: () => void; onShowInLedger: () => void;
}) {
  const [tab, setTabState] = useState<Tab>(() => loadTab(trip.id));
  const setTab = (t: Tab) => { saveTab(trip.id, t); setTabState(t); };
  // The card Summary asked for: Statements scrolls to it.
  const [card, setCard] = useState<string>();
  const base = data.base;
  const open = trip.status === "open";
  const items = useMemo(() => data.items.filter((i) => i.tripId === trip.id), [data.items, trip.id]);
  const totals = useMemo(() => tripTotals(trip, items, base), [trip, items, base]);
  const posted = useMemo(() => data.posted.filter((e) => e.tripId === trip.id), [data.posted, trip.id]);
  const mine = open ? totals.mine : concludedTotals(posted).mine;

  const onExpenses = open && tab === "Expenses";
  // The day buttons belong to Expenses; a phone keeps "You can still spend" there too.
  const top = <TripTop trip={trip} items={items} base={base} mine={mine} today={today()} showDays={onExpenses} showSay={wide || onExpenses} />;
  // A computer shows one filled button: once the trip can be finished, that one is Finish trip, and while
  // an expense is being edited it is that form's Save.
  const ready = open && tab === "Summary" && concludePlan(trip, items, data.accounts, base).problems.length === 0;
  const addButton = open && <button type="button" className={wide && (ready || editing) ? "sbtn big" : "sbtn fill big"} disabled={locked} onClick={onAdd}>Add expense</button>;
  const seg = open && <Segmented label="Trip view" value={tab} options={TABS} onChange={(v) => { setCard(undefined); setTab(v); }} />;
  const content = !open || tab === "Summary"
    ? <Summary trip={trip} data={data} items={items} totals={totals} locked={locked} onCard={(id) => { setCard(id); setTab("Statements"); }} onEdit={onEdit} onDeleted={onDeleted} onShowInLedger={onShowInLedger} />
    : tab === "Statements" ? <Statement trip={trip} data={data} items={items} card={card} locked={locked} />
    : <Expenses trip={trip} data={data} items={items} onItem={onItem} />;

  if (wide) {
    return (
      <div className="travelwide">
        <div className="travelside">
          <div className="traveltitle"><button type="button" className="backbtn" aria-label="Back" onClick={onBack}><PrevIcon /></button><h1>{trip.name}</h1>{when}</div>
          {top}
          {addButton}
        </div>
        <section className="travelpane" aria-label="Trip details">
          {editing && open ? (
            <div className="tripdock" ref={paneRef}>
              {asks}
              <Dock onClose={onCloseItem} locked>
                <SheetHead title="Edit expense" onAction={onCloseItem} />
                <TripExpense key={editing.id} trip={trip} item={editing} data={data} onDone={onItemDone} />
              </Dock>
            </div>
          ) : (
            <>
              <div className="travelseg">{seg}</div>
              {content}
            </>
          )}
        </section>
      </div>
    );
  }
  return (
    <div className="travelcol trippage">
      {top}
      {seg}
      {content}
      {open && tab === "Expenses" && <div className="savebar addbar">{addButton}</div>}
    </div>
  );
}

// ---- Expenses --------------------------------------------------------------------------------

// The expense opened last, to put the focus back on its row.
let lastOpened: string | undefined;

function Expenses({ trip, data, items, onItem }: { trip: Trip; data: TravelData; items: TripItem[]; onItem: (id: string) => void }) {
  const base = data.base;
  // A refund has nothing to edit: its own small sheet offers Delete.
  const [refund, setRefund] = useState<string>();
  const days = useMemo(() => {
    const by = new Map<string, TripItem[]>();
    for (const i of [...items].sort((a, z) => (a.date !== z.date ? (a.date < z.date ? 1 : -1) : a.createdAt < z.createdAt ? 1 : -1))) by.set(i.date, [...(by.get(i.date) ?? []), i]);
    return [...by];
  }, [items]);
  const current = items.find((i) => i.id === refund);
  // Back from an expense, the focus returns to its row.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = lastOpened;
    lastOpened = undefined;
    if (id) list.current?.querySelector<HTMLElement>(`[data-item="${id}"]`)?.focus();
  }, []);
  const pick = (i: TripItem) => {
    if (i.refund) return setRefund(i.id);
    lastOpened = i.id;
    onItem(i.id);
  };
  const money = (n: number) => (n < 0 ? `+${formatMinor(-n, base)}` : formatMinor(n, base));

  return (
    <div ref={list} className="tripitems">
      {!items.length ? (
        <p className="mute tripnone">No expenses yet</p>
      ) : days.map(([date, its]) => {
        // The day's figures are the trip's own sums over that day: paid, and your share of it.
        const day = tripTotals(trip, its, base);
        const est = its.some((i) => !isFinal(i, base)) ? "≈ " : "";
        const name = date === today() ? "Today" : labelDay(date).replace(" ", ", ");
        return (
          <div key={date}>
            <div className="tripday" role="heading" aria-level={2}>
              <b>{name}</b>
              <span>{day.mine !== day.paid && <small>paid {money(day.paid)}</small>}{est}{money(day.mine)}</span>
            </div>
            {its.map((i) => <ItemRow key={i.id} item={i} trip={trip} data={data} onOpen={() => pick(i)} />)}
          </div>
        );
      })}
      {current && <Sheet onClose={() => setRefund(undefined)} locked><RefundOnly item={current} onClose={() => setRefund(undefined)} /></Sheet>}
    </div>
  );
}

function ItemRow({ item, trip, data, onOpen }: { item: TripItem; trip: Trip; data: TravelData; onOpen: () => void }) {
  const base = data.base;
  const b = baseOf(item, trip, base);
  const final = isFinal(item, base);
  const foreign = item.currency !== base;
  const fmt = (n: number) => formatMinor(n, base);
  const mine = item.split && !item.refund && b !== undefined ? tripTotals(trip, [item], base).mine : undefined;
  return (
    <button type="button" className="setrow" data-item={item.id} onClick={onOpen} title="Edit">
      <span className="m">
        {item.note || item.category || "Expense"}
        <small>
          <i className={`dot tone-${categoryTone(item.category)}`} aria-hidden="true" />{" "}
          {item.category || "Other"}{item.refund ? ", refund" : ""}, {accountLabel(data.accounts, item.accountId)}{mine !== undefined && mine !== b ? `, yours ${fmt(mine)}` : ""}
        </small>
      </span>
      <span className={item.refund ? "a in" : "a"}>
        {item.refund ? "+" : ""}{formatMinor(item.amount, item.currency)}
        {/* An estimate starts with "about"; a final figure is ticked. */}
        {foreign && (b === undefined ? <small>Add a rate</small> : final
          ? <small><CheckIcon />{fmt(b)}<span className="visually-hidden"> final</span></small>
          : <small>≈ {fmt(b)}<span className="visually-hidden"> estimated</span></small>)}
      </span>
    </button>
  );
}

function RefundOnly({ item, onClose }: { item: TripItem; onClose: () => void }) {
  const { store, changed } = useLedger();
  const { show } = useToast();
  return (
    <>
      <h3>Refund</h3>
      <p>{formatMinor(item.amount, item.currency)} back on {labelShort(item.date)}.</p>
      <div className="actions">
        <ConfirmButton danger label="Delete" ask="Delete this refund?" onConfirm={() => {
          void (async () => {
            const { removed } = await deleteTripItem(store, item.id);
            changed(); onClose();
            show({ message: "Deleted: refund", undo: async () => { await restoreTripItems(store, removed); }, failed: UNDO_FAILED.delete });
          })();
        }} />
      </div>
    </>
  );
}

// ---- Summary, the record and Finish ----------------------------------------------------------

function Summary({ trip, data, items, totals, locked, onCard, onEdit, onDeleted, onShowInLedger }: {
  trip: Trip; data: TravelData; items: TripItem[]; totals: ReturnType<typeof tripTotals>; locked: boolean;
  onCard: (id: string) => void; onEdit: () => void; onDeleted: () => void; onShowInLedger: () => void;
}) {
  const base = data.base;
  const { store, changed } = useLedger();
  const { show } = useToast();
  const open = trip.status === "open";
  const fmt = (n: number) => formatMinor(n, base);
  const plan = useMemo(() => (open ? concludePlan(trip, items, data.accounts, base) : undefined), [open, trip, items, data.accounts, base]);
  const summary = plan && !plan.problems.length ? concludeSummary(plan.entries) : undefined;
  const reasons = useRef<HTMLDivElement>(null);
  const whyId = useId();
  // Finish is the main button once it can be done.
  const ended = tripPhase(trip, today()).kind === "after";
  const posted = useMemo(() => data.posted.filter((e) => e.tripId === trip.id), [data.posted, trip.id]);
  const record = useMemo(() => concludedTotals(posted), [posted]);
  const byCardPosted = useMemo(() => concludedByCard(posted), [posted]);

  async function conclude() {
    try {
      const { entries } = await concludeTrip(store, trip.id, data.accounts, base);
      changed();
      show({ message: `Finished: ${trip.name}, ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`, undo: async () => { await undoConclude(store, trip.id); }, failed: "Could not undo. The entries are still in your Ledger." });
    } catch (e) {
      show({ message: e instanceof Error ? e.message : "Could not finish the trip" });
    }
  }
  async function remove() {
    const { stamp } = await deleteTrip(store, trip.id);
    changed();
    onDeleted();
    show({ message: `Deleted: ${trip.name}`, undo: async () => { await restoreTrip(store, trip.id, stamp); }, failed: "Could not undo. The trip is still deleted." });
  }

  const cardName = (id: string) => accountLabel(data.accounts, id === "none" ? undefined : id);
  const personName = (id: string) => data.people.find((p) => p.id === id)?.name ?? "Someone";
  const categories = open ? totals.byCategory : record.byCategory;
  const paid = open ? totals.paid : record.paid;
  const mine = open ? totals.mine : record.mine;
  const figure = (label: ReactNode, value: ReactNode, sub?: string) => <div className="setf"><span className="m">{label}{sub && <small>{sub}</small>}</span><span className="a">{value}</span></div>;
  const waitingCount = plan?.waiting.reduce((n, w) => n + w.count, 0) ?? 0;

  const where = categories.length > 1 && (
    <>
      <h2 className="seth">Where it went</h2>
      {categories.map((c) => <div key={c.category} className="tripleg"><i className={`dot tone-${categoryTone(c.category)}`} aria-hidden="true" /><span>{c.category}</span><b>{fmt(c.paid)}</b></div>)}
    </>
  );

  if (!open) {
    return (
      <>
        {posted.length > 0 && <button type="button" className="setrow" onClick={onShowInLedger}><span className="m triplink">See it in the Ledger</span><NextIcon /></button>}
        <h2 className="seth">Expenses</h2>
        {[...posted].sort((a, z) => newestFirst({ type: "entry", date: a.date, entry: a }, { type: "entry", date: z.date, entry: z })).map((e) => (
          <div key={e.id} className="setf">
            <span className="m">{e.note || e.category || "Expense"}<small><i className={`dot tone-${categoryTone(e.category)}`} aria-hidden="true" /> {e.category || "Other"}{e.refund ? ", refund" : ""}, {cardName(e.accountId ?? "none")}, {labelShort(e.date)}{e.split && !e.refund && myShare(e.amount, e.split) !== e.amount ? `, yours ${fmt(myShare(e.amount, e.split))}` : ""}</small></span>
            <span className={e.refund ? "a in" : "a"}>{e.refund ? "+" : ""}{fmt(e.amount)}{e.local && <small>{formatMinor(e.local.amount, e.local.currency)}</small>}</span>
          </div>
        ))}
        {mine !== paid && figure("You paid", fmt(paid))}
        {mine !== paid && figure("Your share", fmt(mine))}
        {byCardPosted.length > 1 && byCardPosted.map((c) => <div key={c.accountId}>{figure(cardName(c.accountId), fmt(c.paid), `${c.count} ${c.count === 1 ? "entry" : "entries"}`)}</div>)}
        {where}
        <fieldset className="plain" disabled={locked}>
          <div className="tripfoot"><ConfirmButton danger label="Delete record" ask={`Delete the ${trip.name} record? Its ${posted.length} entries stay.`} onConfirm={() => void remove()} /></div>
        </fieldset>
      </>
    );
  }

  return (
    <>
      {figure("You paid", fmt(paid))}
      {figure("Your share", fmt(mine))}
      {summary?.owed.map((o) => <div key={o.personId}>{figure(o.amount > 0 ? `${personName(o.personId)} owes you` : `You owe ${personName(o.personId)}`, <span className={o.amount > 0 ? "in" : undefined}>{fmt(Math.abs(o.amount))}</span>)}</div>)}
      {totals.byCard.map((c) => {
        const needs = items.filter((i) => (i.accountId ?? "none") === c.accountId && i.currency !== base);
        return (
          <button key={c.accountId} type="button" className="setrow" onClick={() => onCard(c.accountId)}>
            <span className="m">{cardName(c.accountId)}<small>{needs.length ? "Statement amounts" : `In ${base}, nothing to type`}{totals.byCard.length > 1 && `, ${fmt(c.paid)}`}</small></span>
            <span className="a">{c.final} of {c.count} done</span>
            <NextIcon />
          </button>
        );
      })}
      {totals.unrated > 0 && <p className="mute small">{totals.unrated} {totals.unrated === 1 ? "expense has" : "expenses have"} no rate and {totals.unrated === 1 ? "is" : "are"} left out. Add a rate under Edit trip.</p>}
      {where}
      <fieldset className="plain" disabled={locked}>
        <div className="tripfoot">
          <button type="button" className="sbtn" onClick={onEdit}>Edit trip</button>
          <ConfirmButton danger label="Delete trip" ask={`Delete ${trip.name} and its ${items.length} ${items.length === 1 ? "expense" : "expenses"}?`} onConfirm={() => void remove()} />
        </div>
        <div className="tripfinish">
          {summary ? (
            <p aria-live="polite">
              Finishing adds {summary.count} {summary.count === 1 ? "expense" : "expenses"} to your Ledger, {summary.from === summary.to ? `on ${labelShort(summary.from)}` : `from ${labelShort(summary.from)} to ${labelShort(summary.to)}`}.
              {!ended && ` The trip runs to ${labelShort(tripEnd(trip))}.`}
            </p>
          ) : (
            <div id={whyId} ref={reasons} tabIndex={-1} aria-live="polite">
              {plan?.problems.map((p, i) => (
                <p key={i}>{plan.waiting.length && p === waitingText(plan.waiting, data.accounts)
                  ? `${waitingCount} ${waitingCount === 1 ? "expense still needs" : "expenses still need"} a statement amount.`
                  : p.replace("to conclude", "to finish")}</p>
              ))}
            </div>
          )}
          {summary
            ? <ConfirmButton primary label="Finish trip" ask={`Yes, add ${summary.count} ${summary.count === 1 ? "expense" : "expenses"}`} onConfirm={() => void conclude()} />
            : <button type="button" className="sbtn big off" aria-disabled="true" aria-describedby={whyId} onClick={() => reasons.current?.focus()}>Finish trip</button>}
        </div>
      </fieldset>
    </>
  );
}
