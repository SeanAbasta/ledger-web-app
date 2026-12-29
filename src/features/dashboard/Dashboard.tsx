import { shownMoney } from "../../ui/shownMoney";
import { useEffect, useRef, useState } from "react";
import { getSettings, list } from "../../data/collections";
import { addDays, addMonths, labelMonth, labelShort, monthEnd, monthStart, today, weekday } from "../../data/dates";
import { formatMinor } from "../../data/money";
import { loadEntries } from "../../data/months";
import { percentOf } from "../../data/percent";
import { ledgerItems } from "../../data/rules";
import { dailyStats, NO_ACCOUNT, plannedSummary, summarize, topCategories, type AccountFilter, type CategorySpend, type Summary } from "../../data/summary";
import { tripTotals } from "../../data/tripMath";
import { tripReminders } from "../../data/tripReminders";
import { loadTripsFile } from "../../data/trips";
import type { Account } from "../../data/schema";
import { loadWorld } from "../../data/world";
import { AccountOptions } from "../../ui/AccountOptions";
import { categoryTone } from "../../ui/categoryColor";
import { NextIcon, PrevIcon } from "../../ui/icons";
import { useLedger } from "../../ui/Ledger";
import { useNav } from "../../ui/nav";
import { ScreenHeader } from "../../ui/ScreenHeader";
import { Sheet } from "../../ui/Sheet";
import { useTodayKey } from "../../ui/useTodayKey";
import { useWide } from "../../ui/useWide";
import { loadMoney, type MoneyData } from "../comingUp/loadMoney";
import { PickSelect } from "../add/parts";
import { Hero } from "../overview/Hero";
import { LinkRow } from "../overview/LinkRow";
import { Stepper } from "../overview/Stepper";
import { roveTo } from "./rove";
import { YearView } from "./YearView";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const longMonth = (m: string) => new Date(`${m.slice(0, 7)}-15T12:00:00`).toLocaleDateString("en-US", { month: "long" });

interface TripLine { tripId: string; name: string; late: boolean; mine: number; exact: boolean }

interface View {
  from: string;
  isCurrent: boolean;
  future: boolean;
  /** What was spent (a month to come: what is scheduled). */
  cur: Summary;
  /** `cur.byDay` with what is still scheduled after today. */
  days: number[];
  prevTotal: number;
  prevTo: string;
  trips: TripLine[];
  money: MoneyData;
  firstMonth: string;
}

/** The colour of a calendar day, by how it compares with the month's usual day. */
const shade = (v: number, average: number) => (v <= 0 ? "quiet" : v < average / 2 ? "light" : v >= average * 1.8 ? "heavy" : "usual");

/** The month as a grid from Monday. Days that happened or have something scheduled open in the Ledger. */
function Calendar({ days, from, elapsed, todayIdx, average, base, onOpen }: { days: number[]; from: string; elapsed: number; todayIdx: number; average: number; base: string; onOpen: (date: string) => void }) {
  // One tab stop for the whole calendar; the arrow keys move between the days that are buttons.
  const box = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number>();
  const isButton = (i: number) => i < elapsed || (days[i] ?? 0) > 0;
  const stop = active !== undefined && isButton(active) ? active : todayIdx >= 0 ? todayIdx : Math.max(0, days.findIndex((_, i) => isButton(i)));
  const onKeyDown = (e: React.KeyboardEvent) => {
    const to = roveTo(e.key, stop, days.length, isButton);
    if (to === undefined) return;
    e.preventDefault();
    setActive(to);
    box.current?.querySelector<HTMLElement>(`[data-i="${to}"]`)?.focus();
  };
  return (
    <div ref={box} className="ov-cal" role="group" aria-label={`Daily spending, ${labelMonth(from)}`} onKeyDown={onKeyDown}>
      {WEEK.map((w, i) => <u key={`w${i}`} aria-hidden="true">{w}</u>)}
      {Array.from({ length: weekday(from) }, (_, i) => <span key={`b${i}`} />)}
      {days.map((v, i) => {
        const past = i < elapsed;
        const cls = `${past ? shade(v, average) : v > 0 ? "plan" : "later"}${i === todayIdx ? " now" : ""}`;
        const date = addDays(from, i);
        if (!isButton(i)) return <span key={i} className={cls}>{i + 1}</span>;
        const what = !past ? `planned ${formatMinor(v, base)}` : v ? `spent ${formatMinor(v, base)}` : "nothing spent";
        return (
          <button key={i} type="button" data-i={i} tabIndex={i === stop ? 0 : -1} onFocus={() => setActive(i)} className={cls} aria-label={`${labelShort(date)}${i === todayIdx ? ", today" : ""}, ${what}, open in the Ledger`} onClick={() => onOpen(date)}>
            {i + 1}
          </button>
        );
      })}
    </div>
  );
}

/** The colour bar and the list under it; a tap on a name opens its biggest expenses. */
export function Categories({ cats, base, onPick }: { cats: CategorySpend[]; base: string; onPick?: (c: string) => void }) {
  // Shares of what was spent per category. A refund for an earlier month's purchase can leave a category
  // below zero; it is left out, so shares use the categories shown.
  const total = cats.reduce((a, c) => a + c.amount, 0);
  if (total <= 0) return null;
  return (
    <div className="ov-cats">
      <div className="ov-cbar" role="img" aria-label={`Spending by category, total ${formatMinor(total, base)}`}>
        {cats.map((c) => <i key={c.category} className={`tone-${categoryTone(c.category)}`} style={{ flexGrow: c.amount }} />)}
      </div>
      <ul>
        {cats.map((c) => {
          const inner = (
            <>
              <i className={`dot tone-${categoryTone(c.category)}`} aria-hidden="true" />
              <span>{c.category}<small>{percentOf(c.amount, total)}%</small></span>
              <b>{formatMinor(c.amount, base)}</b>
            </>
          );
          return <li key={c.category}>{onPick ? <button type="button" onClick={() => onPick(c.category)}>{inner}</button> : <div>{inner}</div>}</li>;
        })}
      </ul>
    </div>
  );
}

/** Overview: what was spent, where it went, which days, and the way to cards, money left and month end. */
export function Dashboard() {
  const { store, rev } = useLedger();
  const { screen, go, update } = useNav();
  const wide = useWide();
  const t = today();
  // Kept on the screen's description, so Back returns to the month and account that were on show.
  const year = screen.date?.length === 4 ? Number(screen.date) : undefined;
  const anchor = screen.date && !year ? screen.date : monthStart(t);
  const acct = screen.id ?? ""; // "" is all accounts, an account id, or NO_ACCOUNT
  const [v, setV] = useState<View & { acct: string }>();
  const [picking, setPicking] = useState(false);
  const [cat, setCat] = useState<string>();
  const show = (date: string) => update({ date });
  const step = (n: number) => (year ? show(String(year + n)) : show(addMonths(monthStart(anchor), n)));
  useTodayKey(() => show(year ? String(Number(t.slice(0, 4))) : monthStart(t)));

  useEffect(() => {
    let stale = false; // a slower load for a month already left must not overwrite a newer one
    (async () => {
      const now = today();
      const from = monthStart(anchor);
      const to = monthEnd(anchor);
      const isCurrent = from === monthStart(now);
      const spentTo = to < now ? to : now; // only what has happened
      const prevFrom = addMonths(from, -1);
      const prevTo = isCurrent ? addMonths(spentTo, -1) : monthEnd(prevFrom);
      const [settings, rules, entries, world, money, tripFile] = await Promise.all([getSettings(store), list(store, "rules"), loadEntries(store, prevFrom, to), loadWorld(store), loadMoney(store), loadTripsFile(store)]);
      const base = settings.baseCurrency;
      // This month and last month use the same filter, so the comparison is like for like.
      const filter: AccountFilter | undefined = acct ? { account: acct, live: world.accounts.map((a) => a.id) } : undefined;
      const future = from > now;
      const spent = summarize(future ? [] : ledgerItems(entries, rules, from, spentTo), base, from, to, world.entries, filter);
      // The calendar also marks what is still scheduled; a month to come shows only that.
      const plan = future || isCurrent ? plannedSummary(ledgerItems(entries, rules, from, to), base, from, to, now, world.entries, filter) : undefined;
      const prev = summarize(ledgerItems(entries, rules, prevFrom, prevTo), base, prevFrom, prevTo, world.entries, filter);
      // Trips whose money is not in the Ledger yet, at my share. An ended one wins over open ones.
      const reminders = tripReminders(tripFile.trips, tripFile.tripItems, base, now);
      const lines = reminders.map((r) => {
        const trip = tripFile.trips.find((x) => x.id === r.tripId)!;
        return { tripId: r.tripId, name: r.name, late: r.late, exact: r.exact, mine: tripTotals(trip, tripFile.tripItems.filter((i) => i.tripId === r.tripId), base).mine };
      });
      const late = lines.filter((l) => l.late);
      const dates = [...world.entries.filter((e) => !e.deleted).map((e) => e.date), ...world.rules.map((r) => r.start), now];
      if (stale) return;
      setV({ acct, from, isCurrent, future, cur: future ? plan! : spent, days: (plan ?? spent).byDay, prevTotal: prev.total, prevTo, trips: late.length ? late : lines, money, firstMonth: monthStart(dates.reduce((a, d) => (d < a ? d : a))) });
    })();
    return () => { stale = true; };
  }, [store, rev, anchor, acct]);

  const last = addMonths(monthStart(t), 12);
  const thisYear = Number(t.slice(0, 4));
  const stepper = year ? (
    <Stepper unit="year" text={String(year)} onPick={() => setPicking(true)} onPrev={() => step(-1)} onNext={year < thisYear ? () => step(1) : undefined} />
  ) : (
    <Stepper unit="month" text={wide ? longMonth(anchor) : `${SHORT[Number(anchor.slice(5, 7)) - 1]}${anchor.slice(0, 4) === t.slice(0, 4) ? "" : ` ${anchor.slice(0, 4)}`}`}
      onPick={() => setPicking(true)} onPrev={() => step(-1)} onNext={monthStart(anchor) < last ? () => step(1) : undefined} />
  );

  const accounts = v?.money.world.accounts ?? [];
  const picker = picking && v && (
    <MonthPicker anchor={anchor} year={year} first={v.firstMonth} last={last} acct={acct} accounts={accounts}
      onShow={(date) => { show(date); setPicking(false); }} onAcct={(id) => update({ id: id || undefined })} onClose={() => setPicking(false)} />
  );

  const frame = (body: React.ReactNode) => (
    <>
      <ScreenHeader title="Overview">{!wide && stepper}</ScreenHeader>
      <section className="body"><div className="tabfade">{body}</div></section>
      {picker}
    </>
  );

  if (year) return frame(<YearView year={year} head={wide ? stepper : undefined} />);
  if (!v) return frame(null);

  const { cur, from, isCurrent, future, prevTotal, money } = v;
  const base = money.base;
  // Four names and the rest, as drawn (the year has room for five).
  const cats = topCategories(cur.byCategory, 4);
  const catTotal = cats.reduce((a, c) => a + c.amount, 0);
  const todayIdx = isCurrent ? Number(today().slice(8)) - 1 : -1;
  // Days of this month that have happened: up to today, all of a past month, none of a future one.
  const elapsed = isCurrent ? todayIdx + 1 : future ? 0 : cur.byDay.length;
  const average = dailyStats(cur.byDay, elapsed).average;
  const acctName = v.acct === NO_ACCOUNT ? "No account or removed" : accounts.find((a) => a.id === v.acct)?.name;
  const diff = cur.total - prevTotal;
  const prevFrom = addMonths(from, -1);
  const than = isCurrent ? (v.prevTo === prevFrom ? labelShort(prevFrom) : `${labelShort(prevFrom)} to ${Number(v.prevTo.slice(8))}`) : longMonth(prevFrom);
  const picked = cats.find((c) => c.category === cat);
  const due = money.cards.reduce((a, c) => a + c.st.remaining, 0);
  const end = money.fc.months[0]!;

  const spending = (
    <>
      <Hero minor={cur.total} currency={base} word={future ? "to come" : "spent"} />
      {acctName && <p className="ov-acct"><span className="tag">{acctName}</span></p>}
      {!future && prevTotal > 0 && cur.total !== 0 && (
        <p className="ov-say">{diff === 0 ? <>Same as {than}</> : <><b>{formatMinor(Math.abs(diff), base)} {diff > 0 ? "more" : "less"}</b> than {than}</>}</p>
      )}
      {v.trips.map((r) => (
        <button key={r.tripId} type="button" className="ov-trip" onClick={() => go({ tab: "Travel", id: r.tripId })}>
          {r.late ? <><b>{r.name} has ended.</b> Finish it to add {r.exact ? "" : "≈ "}{formatMinor(r.mine, base)}</> : <>{r.name} is not in this yet, {r.exact ? "" : "≈ "}{formatMinor(r.mine, base)}</>}
          <NextIcon />
        </button>
      ))}
      <Categories cats={cats} base={base} onPick={setCat} />
    </>
  );
  const below = (
    <>
      <div className={v.trips.length ? "ov-calbox small" : "ov-calbox"}>
        <Calendar days={v.days} from={from} elapsed={elapsed} todayIdx={todayIdx} average={average} base={base} onOpen={(date) => go({ tab: "Ledger", sub: "day", date })} />
      </div>
      {cur.unconverted > 0 && <p className="ov-note">{cur.unconverted} foreign {cur.unconverted === 1 ? "amount has" : "amounts have"} no rate and {cur.unconverted === 1 ? "is" : "are"} left out.</p>}
      <p className="visually-hidden" role="status">{isCurrent ? "" : `Showing ${labelMonth(from)}`}</p>
      {/* Balances are not filtered by account, so these lines step aside while one is chosen. */}
      {!v.acct && (
        <div className="ov-rows bottom">
          <LinkRow label="Cards and accounts" value={money.cards.length ? (due > 0 ? `${formatMinor(due, base)} due` : "Nothing due") : shownMoney(money.balances.totalBase, base)} onClick={() => go({ tab: "Overview", sub: "cards" })} />
          <LinkRow label="Money left after bills" value={money.money.left < 0 ? `${formatMinor(-money.money.left, base)} short` : formatMinor(money.money.left, base)} onClick={() => go({ tab: "Overview", sub: "money" })} />
          <LinkRow label={`In the bank by ${labelShort(monthEnd(end.month))}`} value={end.end < 0 ? `${formatMinor(-end.end, base)} short` : formatMinor(end.end, base)} onClick={() => go({ tab: "Overview", sub: "end" })} />
        </div>
      )}
    </>
  );

  return (
    <>
      {frame(wide
        ? <div className="ov-two"><div className="ov-col">{stepper}{spending}</div><div className="ov-col">{below}</div></div>
        : <div className="ov-home">{spending}{below}</div>)}
      {picked && (
        <Sheet onClose={() => setCat(undefined)}>
          <div className="ov-catsheet">
            <div className="ov-sheethead"><h3><i className={`dot tone-${categoryTone(picked.category)}`} aria-hidden="true" />{picked.category}</h3><button type="button" className="ap-link" onClick={() => setCat(undefined)}>Done</button></div>
            <Hero minor={picked.amount} currency={base} word={future ? "to come" : "spent"} />
            <p className="ov-say">{percentOf(picked.amount, catTotal)}% of {future ? `what's to come in ${longMonth(from)}` : `${longMonth(from)} spending`}</p>
            <p className="ov-lab">{picked.members ? "Made up of" : "Biggest"}</p>
            {picked.members
              ? picked.members.map((m) => <div key={m.category} className="ov-item"><span>{m.category}</span><b>{formatMinor(m.amount, base)}</b></div>)
              : (picked.top ?? []).map((i, n) => <div key={n} className="ov-item"><span>{i.label}<small>{labelShort(i.date)}{i.planned ? ", planned" : ""}</small></span><b>{formatMinor(i.amount, base)}</b></div>)}
            {!picked.members && <LinkRow label={<span className="ov-blue">All {picked.category} in the Ledger</span>} onClick={() => go({ tab: "Ledger", sub: "cat", id: picked.category, date: isCurrent ? today() : from })} />}
          </div>
        </Sheet>
      )}
    </>
  );
}

/** The month's name opens this: a month, the whole year, and which account's spending. */
function MonthPicker({ anchor, year: shownYear, first, last, acct, accounts, onShow, onAcct, onClose }: { anchor: string; year?: number; first: string; last: string; acct: string; accounts: Account[]; onShow: (date: string) => void; onAcct: (id: string) => void; onClose: () => void }) {
  const [y, setY] = useState(shownYear ?? Number(anchor.slice(0, 4)));
  const lo = Number(first.slice(0, 4));
  const hi = Number(last.slice(0, 4));
  return (
    <Sheet onClose={onClose}>
      <div className="ov-picker">
        <div className="ov-sheethead"><h3>Show</h3><button type="button" className="ap-link" onClick={onClose}>Done</button></div>
        <div className="ov-yearrow">
          <button type="button" className="ov-round" aria-label="Previous year" disabled={y <= lo} onClick={() => setY(y - 1)}><PrevIcon /></button>
          <b aria-live="polite">{y}</b>
          <button type="button" className="ov-round" aria-label="Next year" disabled={y >= hi} onClick={() => setY(y + 1)}><NextIcon /></button>
        </div>
        <div className="ov-grid">
          {SHORT.map((name, i) => {
            const m = `${y}-${String(i + 1).padStart(2, "0")}-01`;
            return <button key={name} type="button" disabled={m < first || m > last} aria-pressed={!shownYear && m === monthStart(anchor)} aria-label={labelMonth(m)} onClick={() => onShow(m)}>{name}</button>;
          })}
        </div>
        <LinkRow label="Whole year" value={String(y)} onClick={() => onShow(String(y))} />
        {accounts.length > 0 && !shownYear && (
          <div className="ov-item tall"><span>Spending from</span>
            <PickSelect label="Spending from" value={acct} onChange={onAcct} shown={acct === NO_ACCOUNT ? "No account or removed" : accounts.find((a) => a.id === acct)?.name ?? "All accounts"}>
              <option value="">All accounts</option>
              <AccountOptions accounts={accounts} />
              <option value={NO_ACCOUNT}>No account or removed</option>
            </PickSelect>
          </div>
        )}
      </div>
    </Sheet>
  );
}
