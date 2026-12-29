import { useEffect, useRef, useState, type ReactNode } from "react";
import { labelMonth, today } from "../../data/dates";
import { formatMinor } from "../../data/money";
import { topCategories } from "../../data/summary";
import { loadWorld } from "../../data/world";
import { yearReport, type YearReport } from "../../data/ytd";
import { useLedger } from "../../ui/Ledger";
import { Popover, usePopover } from "../../ui/Popover";
import { useWide } from "../../ui/useWide";
import { Hero } from "../overview/Hero";
import { Categories, longMonth } from "./Dashboard";

const signed = (n: number, base: string) => (n < 0 ? "−" : n > 0 ? "+" : "") + formatMinor(Math.abs(n), base);

/** One year at a glance: spent against income, month by month, and where the money went. Read-only. */
export function YearView({ year, head }: { year: number; head?: ReactNode }) {
  const { store, rev } = useLedger();
  const wide = useWide();
  const thisYear = Number(today().slice(0, 4));
  const [data, setData] = useState<{ r: YearReport; base: string }>();
  const pop = usePopover<number>();
  const chartRef = useRef<HTMLDivElement>(null);
  const { close } = pop;
  useEffect(() => close(), [data, close]);

  useEffect(() => {
    let stale = false; // a slower load for a year already left must not overwrite a newer one
    (async () => {
      const w = await loadWorld(store);
      const r = yearReport({ entries: w.entries, rules: w.rules, base: w.base, year, today: today() });
      if (!stale) setData({ r, base: w.base });
    })();
    return () => { stale = true; };
  }, [store, rev, year]);

  if (!data || data.r.year !== year) return <>{head}</>;
  const { r, base } = data;
  if (r.future || r.empty) return <>{head}<p className="ov-say">{r.future ? `${year} has not started.` : `Nothing in ${year}.`}</p></>;
  const max = Math.max(...r.months.map((m) => m.spent), 1);
  const nowIdx = r.year === thisYear ? Number(today().slice(5, 7)) - 1 : -1;
  const open = pop.openKey !== undefined ? r.months[pop.openKey] : undefined;
  const change = r.lastYear?.change ?? 0;

  const left = (
    <>
      {head}
      <Hero minor={r.spent} currency={base} word="spent" />
      {r.income > 0 && (
        <p className="ov-say">
          {r.net === 0 ? <>The same as you earned</> : <><b className={r.net > 0 ? "ov-good" : "ov-warn"}>{formatMinor(Math.abs(r.net), base)} {r.net > 0 ? "less" : "more"}</b> than you earned</>}
        </p>
      )}
      <div ref={chartRef} className="ov-year">
        {r.months.map((m, i) => (
          <button key={m.month} type="button" className={i === nowIdx ? "on" : ""} aria-expanded={pop.openKey === i}
            aria-label={`${labelMonth(m.month)}, spent ${formatMinor(m.spent, base)}, income ${formatMinor(m.income, base)}`} {...pop.trigger(i)}>
            <i style={{ height: m.spent > 0 ? `calc((100% - 24px) * ${Math.max(m.spent / max, 0.02)})` : 0 }} />
            <span aria-hidden="true">{longMonth(m.month)[0]}</span>
          </button>
        ))}
        {open && (
          <Popover open={pop.open} container={chartRef} popRef={pop.popRef} id="yearpop" label={`${labelMonth(open.month)} breakdown`}>
            <div className="pophead"><b>{labelMonth(open.month)}</b></div>
            <ul className="poplist">
              <li><span>Spent</span><span>{formatMinor(open.spent, base)}</span></li>
              <li><span>Income</span><span>{formatMinor(open.income, base)}</span></li>
              <li><span>Net</span><span>{signed(open.income - open.spent, base)}</span></li>
            </ul>
          </Popover>
        )}
      </div>
    </>
  );
  const facts = (
    <div className="ov-facts">
      <div className="ov-kv"><span>Income</span><span>{formatMinor(r.income, base)}</span></div>
      <div className="ov-kv"><span>Average a month</span><span>{formatMinor(r.average, base)}</span></div>
      {r.highest && <div className="ov-kv"><span>Highest, {longMonth(r.highest.month)}</span><span>{formatMinor(r.highest.amount, base)}</span></div>}
      {r.lastYear && <div className="ov-kv"><span>{change === 0 ? "Same as" : `${Math.abs(change)}% ${change < 0 ? "less" : "more"} than`} the same period of {r.year - 1}</span><span>{formatMinor(r.lastYear.spent, base)}</span></div>}
      {r.unconverted > 0 && <p className="ov-note">{r.unconverted} foreign {r.unconverted === 1 ? "amount has" : "amounts have"} no rate and {r.unconverted === 1 ? "is" : "are"} left out.</p>}
    </div>
  );
  const cats = <Categories cats={topCategories(r.categories)} base={base} />;
  return wide
    ? <div className="ov-two"><div className="ov-col">{left}{facts}</div><div className="ov-col">{cats}</div></div>
    : <div className="ov-home">{left}{cats}{facts}</div>;
}
