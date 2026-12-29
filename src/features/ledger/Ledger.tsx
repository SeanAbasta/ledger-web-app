import { useEffect, useMemo, useRef, useState } from "react";
import { getSettings, list, listAll, nameOf } from "../../data/collections";
import { toBase } from "../../data/base";
import { addDays, addMonths, contains, labelDay, labelMonth, labelShort, monthEnd, monthStart, periodOf, today, weekStart, type Period } from "../../data/dates";
import { categoryChoices, itemMatches } from "../../data/ledgerFilter";
import { addRefund, deleteEntry, loadAllEntries, loadEntries, refundable, restoreEntry } from "../../data/months";
import { formatMinor, parseMinor } from "../../data/money";
import { ledgerItems, type LedgerItem, type Occurrence } from "../../data/rules";
import { incomeEditor } from "../../data/sideIncome";
import { myShare } from "../../data/splits";
import { indexEntries, summarize } from "../../data/summary";
import { isCard, type Account, type Entry, type Person, type Rule } from "../../data/schema";
import { tripNames } from "../../data/trips";
import { IncomeForm } from "../add/IncomeForm";
import { PickDate, PickSelect } from "../add/parts";
import { PlanSheet } from "./PlanSheet";
import { SheetHead } from "../cards/SheetHead";
import { dayShare, shareLine } from "./rowShare";
import { itemTags, tripTag } from "./rowTags";
import { allTimeRange, emptyAction, groupByDay, groupByMonth } from "./allTime";
import { withPurchases } from "./refundIndex";
import { EditExpense } from "./EditExpense";
import { focusInto } from "../../ui/focusInto";
import { TransferForm } from "./TransferForm";
import { MoneyInput } from "../../ui/MoneyInput";
import { Sheet } from "../../ui/Sheet";
import { useWide } from "../../ui/useWide";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { confirmLabel } from "../../ui/confirm";
import { categoryTone } from "../../ui/categoryColor";
import { CloseIcon, NextIcon, PrevIcon } from "../../ui/icons";
import { useLedger } from "../../ui/Ledger";
import { DiscardAsk, useDirtyPane } from "../../ui/dirtyPane";
import { useLeaveGuard } from "../../ui/leaveGuard";
import { useNav } from "../../ui/nav";
import { ScreenHeader } from "../../ui/ScreenHeader";
import { useShortcuts } from "../../ui/shortcuts";
import { useSync } from "../../ui/Sync";
import { SyncBanner } from "../../ui/SyncBanner";
import { UNDO_FAILED, useToast } from "../../ui/Toast";
import { useTodayKey } from "../../ui/useTodayKey";
import { Totals } from "../../ui/Totals";

export type View = Period;
type Dir = -1 | 0 | 1;
const PERIODS = ["Day", "Week", "Month"] as const;
const EVERY = "Every month";

export interface LedgerProps {
  initialDate?: string;
  initialView?: View;
  notice?: string;
  tripFilter?: string;
  /** Open searching, filtered to this category (from Overview). */
  initialCat?: string;
  initialSearch?: boolean;
  /** Open this entry, or this plan's payment on `initialDate`, once loaded. */
  initialOpen?: string;
  /** The list beside Add on computers: a row or Search goes to the Ledger tab. */
  aside?: boolean;
  onAdd?: () => void;
  onOpenTrip?: (tripId: string) => void;
}

function shift(view: View, anchor: string, dir: 1 | -1): string {
  return view === "Day" ? addDays(anchor, dir) : view === "Week" ? addDays(anchor, 7 * dir) : addMonths(monthStart(anchor), dir);
}

/** "Fri, Dec 25", as drawn. */
export const longDay = (d: string) => labelDay(d).replace(" ", ", ");
const range = (a: string, b: string) => `${labelShort(a)} to ${a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(8)) : labelShort(b)}`;
const longMonth = (d: string, t: string) => {
  const name = new Date(`${d.slice(0, 7)}-15T12:00:00`).toLocaleDateString("en-US", { month: "long" });
  return d.slice(0, 4) === t.slice(0, 4) ? name : `${name} ${d.slice(0, 4)}`;
};
function title(view: View, anchor: string, t: string): string {
  const [a, b] = periodOf(view, anchor);
  return view === "Day" ? longDay(a) : view === "Week" ? range(a, b) : longMonth(a, t);
}

interface Loaded {
  anchor: string;
  dir: Dir;
  entries: Entry[];
  /** `entries` plus the purchases their refunds point to in other months. */
  lookup: Entry[];
  rules: Rule[];
  /** People and accounts include removed ones, so old entries still show their names. */
  people: Person[];
  accounts: Account[];
  base: string;
  categories: string[];
  trips: Map<string, string>;
}

export function Ledger({ initialDate, initialView, notice, tripFilter, initialCat, initialSearch, initialOpen, aside, onAdd, onOpenTrip }: LedgerProps = {}) {
  const { store, rev, changed } = useLedger();
  const { show } = useToast();
  const { readOnly } = useSync();
  const nav = useNav();
  const [view, setView] = useState<View>(initialView ?? "Month");
  const [anchor, setAnchor] = useState(initialDate ?? today());
  const [searching, setSearching] = useState(!!initialSearch || !!initialCat);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(initialCat ?? ""); // "" is All categories
  // Only what one trip posted (set from the trip's record); a chip shows it and removes it.
  const [tripId, setTripId] = useState(tripFilter);
  const [scope, setScope] = useState<"period" | "all">(tripFilter ? "all" : "period");
  const [allData, setAllData] = useState<{ entries: Entry[]; rules: Rule[] }>();
  const [laterOpen, setLaterOpen] = useState(false);
  // Undefined until the first period has loaded: no "Nothing here" flash over a list that is coming.
  const [data, setData] = useState<Loaded>();
  const [editing, setEditing] = useState<Entry>();
  const [occ, setOcc] = useState<Occurrence>();
  const [paid, setPaid] = useState<Entry>();
  const [refunding, setRefunding] = useState<{ entry: Entry; left: number }>();
  const [refundAmt, setRefundAmt] = useState("");
  const [refundDate, setRefundDate] = useState(today());
  const [refundErr, setRefundErr] = useState("");
  const dir = useRef<Dir>(0);

  useEffect(() => {
    let stale = false; // a slower load for a period already left must not overwrite a newer one
    (async () => {
      // Wide enough for all three totals: the month, and the week when it runs into another one.
      const [mFrom, mTo, wFrom] = [monthStart(anchor), monthEnd(anchor), weekStart(anchor)];
      const wTo = addDays(wFrom, 6);
      const from = wFrom < mFrom ? wFrom : mFrom;
      const to = wTo > mTo ? wTo : mTo;
      const [entries, rules, people, accounts, s, trips] = await Promise.all([loadEntries(store, from, to), list(store, "rules"), listAll(store, "people"), listAll(store, "accounts"), getSettings(store), tripNames(store)]);
      const lookup = await withPurchases(store, entries);
      if (stale) return;
      const d = dir.current;
      dir.current = 0;
      setData((old) => ({ anchor, dir: old && old.anchor === anchor ? old.dir : d, entries, lookup, rules, people, accounts, base: s.baseCurrency, categories: s.categories, trips }));
    })();
    return () => { stale = true; };
  }, [store, rev, anchor]);

  const t = today();
  const shownAnchor = data?.anchor ?? anchor;
  const [from, to] = periodOf(view, shownAnchor);
  const move = (d: Dir, next: (a: string) => string) => { dir.current = d; setScope("period"); setLaterOpen(false); setAnchor(next); };
  const goToday = () => { const n = today(); move(contains(periodOf(view, anchor), n) ? 0 : n > anchor ? 1 : -1, () => n); };
  useTodayKey(goToday);
  useShortcuts((s, e) => { if (s === "search" && !aside) { e.preventDefault(); setSearching(true); } });

  const base = data?.base ?? "PHP";
  const accounts = data?.accounts ?? [];
  const trips = data?.trips ?? new Map<string, string>();
  const rules = data?.rules ?? [];
  const entries = data?.entries;
  // Generated payments after today show too (as upcoming), so a plan that starts later can be found and fixed.
  const all = useMemo(() => (entries ? ledgerItems(entries, rules, from, to) : []), [entries, rules, from, to, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const inTrip = (it: LedgerItem) => !tripId || (it.type === "entry" && it.entry.tripId === tripId);
  const matches = (it: LedgerItem) => itemMatches(it, q, cat) && inTrip(it);
  const items = useMemo(() => all.filter(matches), [all, q, cat, tripId]); // eslint-disable-line react-hooks/exhaustive-deps
  const choices = useMemo(() => categoryChoices(all, data?.categories ?? [], cat), [all, data?.categories, cat]);
  const filtered = !!q.trim() || !!cat || !!tripId;
  const results = searching || filtered;
  const allScope = scope === "all";
  // Its own load and stale flag, so the period's slide and stale guard are untouched.
  useEffect(() => {
    if (scope !== "all") return;
    let stale = false;
    (async () => {
      const [e, r] = await Promise.all([loadAllEntries(store), list(store, "rules")]);
      if (!stale) setAllData({ entries: e, rules: r });
    })();
    return () => { stale = true; };
  }, [store, rev, scope]);
  const months = useMemo(() => {
    if (!allScope || !allData) return undefined;
    const r = allTimeRange(allData.entries, allData.rules, t);
    return groupByMonth(r ? ledgerItems(allData.entries, allData.rules, r[0], r[1]).filter(matches) : []);
  }, [allScope, allData, q, cat, t, tripId]); // eslint-disable-line react-hooks/exhaustive-deps

  const upcoming = (it: LedgerItem) => it.type === "occurrence" && it.date > t;
  const entryIndex = useMemo(() => indexEntries(allScope && allData ? allData.entries : data?.lookup ?? []), [allScope, allData, data?.lookup]);
  // My share, up to today, for the day, week and month that hold the date shown.
  const totals = useMemo(() => PERIODS.map((p) => {
    const [a, b] = periodOf(p, shownAnchor);
    const end = b < t ? b : t;
    const spent = data && a <= t ? summarize(ledgerItems(data.entries, data.rules, a, end), data.base, a, end, data.lookup).total : 0;
    const now = contains([a, b], t);
    const label = p === "Day" ? (now ? "Today" : labelShort(a)) : p === "Week" ? (now ? "This week" : range(a, b)) : now && (view === "Month" || shownAnchor === t) ? "This month" : longMonth(a, t);
    return { key: p, label, value: formatMinor(spent, base), wide: p === "Month" };
  }), [data, shownAnchor, view, t, base]);

  const accountName = (id?: string) => nameOf(id, accounts, "Removed account");

  // Editing fills the screen on phones and the left column on computers. Leaving it with changes asks first.
  // "Changes" means any field typed in or control tapped there.
  const wide = useWide();
  const dirty = useRef(false);
  const [pane, setPane] = useState<HTMLElement | null>(null);
  const [discard, setDiscard] = useState<{ go: () => void }>();
  const paging = !wide && !!(editing || paid);
  const open = !!(editing || paid || occ);
  useDirtyPane(pane, dirty);
  useEffect(() => { if (!open) { dirty.current = false; setDiscard(undefined); } }, [open]);
  const isOpen = (it: LedgerItem) => (it.type === "entry" ? editing?.id === it.entry.id || paid?.id === it.entry.id : !!occ && occ.ruleId === it.occ.ruleId && occ.date === it.date);
  // Focus goes back to the row the edit was opened from, and on phones the list keeps its place.
  const opener = useRef<HTMLElement | null>(null);
  const scrolled = useRef(0);
  const restore = useRef(false);
  useEffect(() => {
    if (open || !restore.current) return;
    restore.current = false;
    if (!wide) window.scrollTo(0, scrolled.current);
    opener.current?.focus({ preventScroll: true });
  }, [open, wide]);
  useEffect(() => { if (paging) { window.scrollTo(0, 0); pane?.querySelector<HTMLElement>("h1, h2, h3")?.focus({ preventScroll: true }); } }, [paging, pane]);
  const leave = (go: () => void) => {
    if (!((wide || paging) && open && dirty.current)) return false;
    setDiscard({ go });
    return true;
  };
  useLeaveGuard(leave);
  const finish = (fn: () => void) => () => { dirty.current = false; restore.current = true; fn(); };
  const close = (fn: () => void) => () => { const done = finish(fn); if (!leave(done)) done(); };
  const shut = () => { setEditing(undefined); setPaid(undefined); setOcc(undefined); setRefunding(undefined); };
  function openItem(it: LedgerItem) {
    if (aside) {
      return nav.go({ tab: "Ledger", date: it.date, sub: it.type === "entry" ? "edit" : "plan", id: it.type === "entry" ? it.entry.id : it.occ.ruleId });
    }
    const el = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const y = window.scrollY;
    const go = () => {
      opener.current = el;
      scrolled.current = y;
      dirty.current = false;
      shut();
      if (it.type === "occurrence") setOcc(it.occ);
      else if (it.entry.kind === "settlement" || it.entry.kind === "transfer") setPaid(it.entry);
      else setEditing(it.entry);
    };
    if (open && dirty.current && !isOpen(it)) setDiscard({ go });
    else go();
  }
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !initialOpen || !data) return;
    const it = all.find((x) => (x.type === "entry" ? x.entry.id === initialOpen : x.occ.ruleId === initialOpen && x.date === initialDate));
    if (!it) return;
    opened.current = true;
    openItem(it);
  }, [data, all]); // eslint-disable-line react-hooks/exhaustive-deps
  // Escape closes the open edit (a sheet on top handles its own).
  useEffect(() => {
    if (!editing && !paid) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector(".scrim")) return;
      e.preventDefault();
      close(shut)();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  const onCard = (e: Entry) => accounts.some((a) => a.id === e.accountId && !(a as { deleted?: true }).deleted && isCard(a));

  async function openRefund(e: Entry) {
    const left = refundable(e, await loadAllEntries(store));
    setRefundAmt(formatMinor(left, e.currency).replace(/[^\d.]/g, ""));
    setRefundDate(today());
    setRefundErr("");
    setRefunding({ entry: e, left });
  }

  async function saveRefund() {
    if (!refunding) return;
    setRefundErr("");
    const minor = parseMinor(refundAmt, refunding.entry.currency);
    if (!minor) return setRefundErr("Enter a valid amount");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(refundDate)) return setRefundErr("Pick a date");
    try {
      await addRefund(store, refunding.entry, minor, refundDate);
      finish(shut)();
      changed();
    } catch (err) {
      setRefundErr(err instanceof Error ? err.message : "Could not save");
    }
  }

  // The full amount paid, refunds taken off. What is still to come is not part of it.
  const paidTotal = (its: LedgerItem[]) =>
    its.reduce((sum, it) => {
      if (upcoming(it)) return sum;
      const x = it.type === "entry" ? it.entry : it.occ;
      if (it.type === "entry" && it.entry.refund) return sum - (toBase(it.entry, base) ?? 0);
      return x.kind === "expense" ? sum + (toBase(x, base) ?? 0) : sum;
    }, 0);
  const signed = (n: number) => (n < 0 ? <span className="in">+{formatMinor(-n, base)}</span> : formatMinor(n, base));
  // Money in (income, refunds, someone paying me back) is green with a plus; money out is plain.
  const moneyIn = (x: Entry | Occurrence) => x.kind === "income" || (x.kind === "settlement" && "direction" in x && x.direction === "in");

  const row = (it: LedgerItem, dated?: boolean) => {
    const x = it.type === "entry" ? it.entry : it.occ;
    const b = toBase(x, base);
    const transfer = it.type === "entry" && it.entry.kind === "transfer";
    const later = upcoming(it);
    const where = transfer ? `${accountName(it.entry.accountId)} to ${accountName(it.entry.toAccountId)}` : x.accountId ? accountName(x.accountId) : "";
    const first = dated ? longDay(it.date) : transfer ? "" : x.category || "Other";
    const trip = tripTag(it, trips);
    // Plain words in the grey line. "yours" already says it is split; a later date and a grey figure say upcoming.
    const words = itemTags(it).filter((g) => g !== "split").map((g) => (g === "recurring" ? "repeats" : g));
    return (
      <button key={it.type === "entry" ? it.entry.id : it.occ.ruleId + it.date} type="button" className={isOpen(it) ? "lg-row picked" : "lg-row"} aria-current={isOpen(it) || undefined} onClick={() => openItem(it)}>
        <span className="lg-main">
          <span className="lg-title">{x.note || x.category || "Transfer"}</span>
          <span className="lg-sub">
            <i className={`dot tone-${categoryTone(x.category)}`} aria-hidden="true" />
            <span>{[first, where, shareLine(it), ...words, trip].filter(Boolean).join(", ")}</span>
          </span>
        </span>
        <span className={later ? "lg-amt later" : moneyIn(x) ? "lg-amt in" : "lg-amt"}>
          {moneyIn(x) ? "+" : ""}{formatMinor(x.amount, x.currency)}
          {x.currency !== base && b !== undefined && <small>≈ {formatMinor(b, base)}</small>}
          {it.type === "entry" && it.entry.local && <small>{formatMinor(it.entry.local.amount, it.entry.local.currency)}</small>}
        </span>
        {dated && <span className="lg-chev" aria-hidden="true"><NextIcon /></span>}
      </button>
    );
  };

  const dayBlock = (date: string, its: LedgerItem[]) => {
    const happened = its.filter((it) => !upcoming(it));
    const full = paidTotal(its);
    const yours = happened.length ? dayShare(happened, base, entryIndex) : 0;
    const name = view === "Day" ? "Your share" : date === t ? "Today" : longDay(date);
    return (
      <section key={date} className="lg-daygroup">
        <div className="lg-day" role="heading" aria-level={2} aria-label={`${date === t ? "Today" : labelDay(date)}, your share ${formatMinor(yours, base)}${yours !== full ? `, paid ${formatMinor(full, base)}` : ""}`}>
          <b>{name}</b>
          <span>{yours !== full && <small>paid {formatMinor(full, base)}</small>}{happened.length > 0 && signed(yours)}</span>
        </div>
        {its.map((it) => row(it))}
      </section>
    );
  };

  // What is still to come in the period on screen: one line that opens in place.
  const now = contains([from, to], t);
  const later = now ? items.filter(upcoming).sort((a, b) => (a.date < b.date ? -1 : 1)) : [];
  const listed = now ? items.filter((it) => !upcoming(it)) : items;
  const laterSum = later.reduce((n, it) => {
    const x = it.type === "entry" ? it.entry : it.occ;
    return x.kind === "expense" ? n + (toBase({ amount: myShare(x.amount, x.split), currency: x.currency }, base) ?? 0) : n;
  }, 0);
  const next = later[0] && (later[0].type === "entry" ? later[0].entry : later[0].occ);
  const groups = groupByDay(listed);
  const periodName = view === "Month" ? longMonth(from, t) : title(view, shownAnchor, t);

  const stopSearch = () => { setSearching(false); setQ(""); setCat(""); setTripId(undefined); setScope("period"); };

  const searchHead = (
    <>
      <div className="lg-search">
        <input className="search" type="text" aria-label="Search" placeholder="Search" autoFocus={!initialCat && !tripFilter} value={q} enterKeyHint="search" onChange={(e) => setQ(e.target.value)} />
        <button type="button" className="ap-link" onClick={stopSearch}>Cancel</button>
      </div>
      <div className="lg-pills">
        <PickSelect label="Category" className="lg-pill" value={cat} onChange={setCat} shown={cat || "All categories"}>
          <option value="">All categories</option>
          {choices.map((c) => <option key={c} value={c}>{c}</option>)}
        </PickSelect>
        <PickSelect label="Search in" className="lg-pill" value={allScope ? "all" : "period"} onChange={(v) => setScope(v as "period" | "all")} shown={allScope ? EVERY : periodName}>
          <option value="period">{periodName}</option>
          <option value="all">{EVERY}</option>
        </PickSelect>
      </div>
    </>
  );

  const nothing = `Nothing${cat ? ` in ${cat}` : ""} in ${allScope ? "any month" : periodName}${q.trim() ? ` has "${q.trim()}"` : ""}`;
  const found = (
    <div className="lg-results">
      {allScope
        ? months && (months.length === 0
          ? <div className="lg-empty"><h2>No matches</h2><p>{nothing}</p></div>
          : months.map(([m, days]) => (
            <section key={m}>
              <div className="lg-day" role="heading" aria-level={2}><b>{labelMonth(`${m}-01`)}</b></div>
              {days.flatMap(([, its]) => its.map((it) => row(it, true)))}
            </section>
          )))
        : data && (items.length === 0 ? <div className="lg-empty"><h2>No matches</h2><p>{nothing}</p></div> : items.map((it) => row(it, true)))}
      {!allScope && <button type="button" className="ap-link lg-every" onClick={() => setScope("all")}>Search every month</button>}
    </div>
  );

  const normal = (
    <>
      <Totals label="Spent, your share" items={totals} selected={view} onSelect={(v) => { dir.current = 0; setLaterOpen(false); setView(v); }} />
      <div className="nav lg-nav">
        <button type="button" className="lg-arrow" aria-label="Previous" onClick={() => move(-1, (a) => shift(view, a, -1))}><PrevIcon /></button>
        <button type="button" className="title" title="Go to today" onClick={goToday}>{title(view, shownAnchor, t)}</button>
        <button type="button" className="lg-arrow" aria-label="Next" onClick={() => move(1, (a) => shift(view, a, 1))}><NextIcon /></button>
        {(wide || aside) && (
          <button type="button" className="lg-find" onClick={() => (aside ? nav.go({ tab: "Ledger", sub: "search" }) : setSearching(true))}><SearchGlyph />Search and filter</button>
        )}
      </div>
      {notice && <p className="mute small hint" role="status">{notice}</p>}
      {data && (
        <div key={`${from}/${to}`} className={data.dir === 1 ? "period next" : data.dir === -1 ? "period prev" : "period"}>
          {later.length > 0 && next && (
            <>
              <button type="button" className="lg-row lg-later" aria-expanded={laterOpen} onClick={() => setLaterOpen(!laterOpen)}>
                <span className="lg-main">
                  <span className="lg-title">Still to come</span>
                  <span className="lg-sub"><span>{next.note || next.category || "Payment"} on {labelShort(later[0]!.date)}{later.length > 1 ? ` and ${later.length - 1} more` : ""}</span></span>
                </span>
                <span className="lg-amt">{formatMinor(laterSum, base)}</span>
                <span className={laterOpen ? "lg-chev down" : "lg-chev"} aria-hidden="true"><NextIcon /></span>
              </button>
              {laterOpen && <div className="lg-laterlist">{later.map((it) => row(it, true))}</div>}
            </>
          )}
          {groups.length === 0 && later.length === 0 && (
            <div className="lg-empty">
              <h2>Nothing here yet</h2>
              {emptyAction([from, to], t, false) === "add" && onAdd && <button type="button" className="btn" onClick={onAdd}>Add expense</button>}
            </div>
          )}
          {groups.map(([date, its]) => dayBlock(date, its))}
        </div>
      )}
    </>
  );

  const chip = tripId && (
    <p className="lg-tripline">
      <button type="button" className="lg-trippill" aria-label={`Showing only ${trips.get(tripId) ?? "one trip"}. Remove this filter.`} onClick={() => { setTripId(undefined); if (!searching) setScope("period"); }}>{trips.get(tripId) ?? "Trip"}<CloseIcon /></button>
    </p>
  );
  const listPart = <>{results ? <>{searchHead}{chip}{found}</> : normal}</>;

  const editTitle = editing
    ? editing.refund ? "Edit refund" : editing.kind === "income" ? "Edit income" : "Edit expense"
    : paid?.kind === "transfer" ? (paid.category === "Card payment" ? "Card payment" : "Transfer") : paid?.note || paid?.category || "Settlement";
  const done = finish(shut);
  const editBody = editing ? (
    <div key={editing.id} className="lg-edit" tabIndex={-1} ref={focusInto}>
      {editing.local && <p className="mute small">Spent as {formatMinor(editing.local.amount, editing.local.currency)}</p>}
      <fieldset className="plain" disabled={readOnly}>
        {/* One-off side income opens its own form; salary entries and refunds open the expense form as before. */}
        {incomeEditor(editing) === "income"
          ? <IncomeForm entry={editing} onDone={done} />
          : <EditExpense entry={editing} onDone={done} onRefund={editing.kind === "expense" && onCard(editing) ? () => void openRefund(editing) : undefined}
              trip={editing.tripId && onOpenTrip ? { name: trips.get(editing.tripId) || "Trip", open: () => onOpenTrip(editing.tripId!) } : undefined} />}
      </fieldset>
    </div>
  ) : paid ? (
    <div key={paid.id} className="lg-edit" tabIndex={-1} ref={focusInto}>
      <fieldset className="plain" disabled={readOnly}>
        {paid.kind === "transfer" ? <TransferForm entry={paid} accounts={accounts} onDone={done} /> : (
          <>
            <p className="mute">{labelDay(paid.date)} · {formatMinor(paid.amount, paid.currency)}</p>
            <div className="lg-bar">
              <ConfirmButton danger label="Delete" ask={confirmLabel("delete", paid)} onConfirm={async () => {
                const gone = paid;
                await deleteEntry(store, gone.date.slice(0, 7), gone.id);
                done();
                changed();
                show({ message: `Deleted: ${gone.note || gone.category || "Settlement"} ${formatMinor(gone.amount, gone.currency)}`, undo: async () => { await restoreEntry(store, gone.date.slice(0, 7), gone.id); }, failed: UNDO_FAILED.delete });
              }} />
            </div>
          </>
        )}
      </fieldset>
    </div>
  ) : null;

  const asks = discard && (
    <DiscardAsk onKeep={() => setDiscard(undefined)} onDiscard={() => { const go = discard.go; setDiscard(undefined); dirty.current = false; go(); }} />
  );

  const sheets = (
    <>
      {refunding && (
        <Sheet key={refunding.entry.id} locked onClose={() => setRefunding(undefined)}>
          <div className="lg-refund">
            <SheetHead title="Refund" onAction={() => setRefunding(undefined)} />
            <p className="mute">{refunding.entry.note || refunding.entry.category}, {labelShort(refunding.entry.date)}, {formatMinor(refunding.entry.amount, refunding.entry.currency)} on {accountName(refunding.entry.accountId)}</p>
            {refunding.left > 0 ? (
              <form onSubmit={(e) => { e.preventDefault(); void saveRefund(); }}>
                <label className="ap-row"><span>Amount back</span><MoneyInput aria-label="Refund amount" value={refundAmt} onChange={setRefundAmt} currency={refunding.entry.currency} /></label>
                <div className="ap-row"><span>Date</span><PickDate label="Date" value={refundDate} onChange={setRefundDate} /></div>
                {refunding.left < refunding.entry.amount && <p className="mute small">{formatMinor(refunding.left, refunding.entry.currency)} left to refund</p>}
                {refundErr && <p className="err" role="alert">{refundErr}</p>}
                <button type="submit" className="ap-savebtn lg-refundsave">Save refund</button>
              </form>
            ) : (
              <p className="mute">Already fully refunded.</p>
            )}
          </div>
        </Sheet>
      )}
      {/* A generated payment: edit, skip this one, end the series. */}
      {occ && <PlanSheet key={occ.ruleId + occ.date} occ={occ} rule={rules.find((r) => r.id === occ.ruleId)} people={data?.people ?? []} onClose={close(() => setOcc(undefined))} docked={wide} />}
    </>
  );

  if (aside) return <div className="lg-aside">{listPart}</div>;

  if (wide) {
    // The open item on the left, the list on the right.
    return (
      <>
        <ScreenHeader title="Ledger" />
        <section className="body">
          <div className="tabfade lg-desk">
            <aside className="lg-pane" aria-label="Edit" ref={setPane}>
              {asks}
              {editing || paid ? <><h2 className="lg-h" tabIndex={-1}>{editTitle}</h2>{editBody}</> : null}
              {!open && <p className="mute">Select a row to edit it.</p>}
              {occ && sheets}
            </aside>
            <div className="lg-list">{listPart}</div>
          </div>
        </section>
        {!occ && sheets}
      </>
    );
  }

  return (
    <>
      {paging ? (
        <ScreenHeader title={editTitle} onBack={close(shut)} />
      ) : results ? (
        <SyncBanner />
      ) : (
        <ScreenHeader title="Ledger">
          <button type="button" className="gear" aria-label="Search and filter" onClick={() => setSearching(true)}><SearchGlyph /></button>
        </ScreenHeader>
      )}
      <section className={results && !paging ? "body lg-searching" : "body"}>
        <div className="tabfade">
          {paging && <div ref={setPane}>{asks}{editBody}</div>}
          <div hidden={paging}>{listPart}</div>
        </div>
      </section>
      {sheets}
    </>
  );
}

const SearchGlyph = () => (
  <svg className="icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
);
