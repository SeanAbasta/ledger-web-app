import { labelMonth } from "../../data/dates";
import { formatMinor } from "../../data/money";
import { forecastStats } from "../../data/summary";
import { useNav } from "../../ui/nav";
import type { MoneyData } from "../comingUp/loadMoney";

const name = (m: string) => new Date(`${m.slice(0, 7)}-15T12:00:00`).toLocaleDateString("en-US", { month: "long" });

/** All 12 months: what comes in, what goes out and what is left in the bank. */
export function Months({ d }: { d: MoneyData }) {
  const { go } = useNav();
  const { fc, base, owed } = d;
  // Figures without the peso sign, as drawn.
  const num = (n: number) => formatMinor(n, base).replace(/[^\d.,-]/g, "");
  const stats = forecastStats(d.balances.totalBase, fc.months);
  return (
    <div className="ov-table">
      <div role="table" aria-label="Forecast, 12 months">
        <div role="row" className="ov-tr head"><span role="columnheader">Month</span><span role="columnheader">Comes in</span><span role="columnheader">Goes out</span><span role="columnheader">In the bank</span></div>
        {fc.months.map((m) => (
          <div key={m.month} role="row" className={m.month === stats.lowest?.month ? "ov-tr low" : "ov-tr"}>
            <span role="cell"><button type="button" aria-label={labelMonth(m.month)} onClick={() => go({ tab: "Overview", sub: "end", date: m.month })}>{labelMonth(m.month).split(" ")[0]}</button></span>
            <span role="cell">{m.noIncome ? <i className="ov-warn">No income</i> : num(m.income + Math.max(m.owed, 0))}</span>
            <span role="cell">{num(m.obligations + m.variable + m.cards + Math.max(-m.owed, 0))}</span>
            <span role="cell">{num(m.end)}</span>
          </div>
        ))}
      </div>
      {stats.below > 0 && <div className="ov-kv"><span>Below zero</span><span className="ov-warn">{stats.below} {stats.below === 1 ? "month" : "months"}</span></div>}
      {stats.lowest && <div className="ov-kv"><span>Lowest, {name(stats.lowest.month)}</span><span>{formatMinor(stats.lowest.amount, base)}</span></div>}
      {stats.highest && <div className="ov-kv"><span>Highest, {name(stats.highest.month)}</span><span>{formatMinor(stats.highest.amount, base)}</span></div>}
      <div className="ov-kv"><span>Change from today</span><span>{stats.change > 0 ? "+" : stats.change < 0 ? "−" : ""}{formatMinor(Math.abs(stats.change), base)}</span></div>
      <p className="ov-note">
        {fc.basis ? `Usual spending is the average of your last ${fc.basis === 1 ? "full month" : `${fc.basis} full months`}.` : "Everyday spending is not in it yet. It needs one full month of entries."}
        {owed.net !== 0 && ` ${name(fc.months[0]!.month)}'s ${formatMinor(Math.abs(owed.net), base)} is what ${owed.net > 0 ? "people owe you" : "you owe people"}.`}
      </p>
    </div>
  );
}
