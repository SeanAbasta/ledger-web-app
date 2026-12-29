import { toBase } from "../../data/base";
import { addDays, daysBetween, labelMonth, labelShort, monthEnd } from "../../data/dates";
import { formatMinor } from "../../data/money";
import { occurrences } from "../../data/rules";
import { isCard } from "../../data/schema";
import { activeSalaryRule, salaryFor } from "../../data/income";
import { myShare } from "../../data/splits";
import { useNav } from "../../ui/nav";
import { Hero } from "../overview/Hero";
import { LinkRow } from "../overview/LinkRow";
import type { MoneyData } from "../comingUp/loadMoney";

const longMonth = (m: string) => new Date(`${m.slice(0, 7)}-15T12:00:00`).toLocaleDateString("en-US", { month: "long" });

/** The scheduled payments behind a month's obligations, by name (the forecast's own list, not on a card). */
function scheduled(d: MoneyData, month: string, from: string): { name: string; date: string; amount: number }[] {
  const { world, base, today: t } = d;
  const cards = world.accounts.filter(isCard);
  const onCard = (id?: string) => !!id && cards.some((c) => c.id === id);
  const share = (x: { amount: number; currency: string; rate?: string; split?: Parameters<typeof myShare>[1] }) => toBase({ amount: myShare(x.amount, x.split), currency: x.currency, rate: x.rate }, base) ?? 0;
  const end = monthEnd(month);
  const out: { name: string; date: string; amount: number }[] = [];
  for (const r of world.rules) {
    for (const o of occurrences(r, month, end)) {
      if (o.kind === "expense" && o.date >= from && !onCard(o.accountId)) out.push({ name: o.note || o.category || "Payment", date: o.date, amount: share({ amount: o.amount, currency: o.currency, split: o.split }) });
    }
  }
  for (const e of world.entries) {
    if (!e.deleted && e.kind === "expense" && e.date >= from && e.date <= end && e.date > t && !onCard(e.accountId)) out.push({ name: e.note || e.category || "Expense", date: e.date, amount: share(e) });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** What will be in the bank at a month's end: the forecast's figures, one line per part. */
export function MonthEnd({ d, month, onMonth, wide }: { d: MoneyData; month: string; onMonth: (m: string) => void; wide?: boolean }) {
  const { go } = useNav();
  const { fc, base, today: t, world } = d;
  const i = Math.max(0, fc.months.findIndex((m) => m.month === month));
  const m = fc.months[i]!;
  const start = i === 0 ? d.balances.totalBase : fc.months[i - 1]!.end;
  const end = monthEnd(m.month);
  const max = Math.max(...fc.months.map((x) => x.end), 1);
  const items = m.obligations ? scheduled(d, m.month, i === 0 ? addDays(t, 1) : m.month) : [];
  const named = items.length <= 4 && items.reduce((a, x) => a + x.amount, 0) === m.obligations;
  const line = (label: string, amount: number, sign: "+" | "−" | "") => (
    <div key={label} className="ov-kv"><span>{label}</span><span>{sign}{formatMinor(Math.abs(amount), base)}</span></div>
  );
  // A card statement that is out but leaves the bank after this month.
  const later = i === 0 ? d.money.statements.filter((s) => s.due > end) : [];
  const total = later.reduce((a, s) => a + s.amount, 0);
  const salary = salaryFor(m.month.slice(0, 7) + "-01", world.entries, world.rules)?.amount ?? activeSalaryRule(world.rules, t)?.amount;
  const go2 = (sub: string) => go({ tab: "Overview", sub }, { replace: wide });
  const daysLeft = daysBetween(t, end);
  return (
    <div className="ov-end">
      <Hero minor={Math.abs(m.end)} currency={base} word={m.end < 0 ? "short" : "in the bank"} />
      <div className="ov-months" role="group" aria-label="Month ends for the next 12 months">
        {fc.months.map((x, n) => (
          <button key={x.month} type="button" className={`${n === i ? "on" : ""}${x.end < 0 ? " neg" : ""}`} aria-pressed={n === i}
            aria-label={`${labelMonth(x.month)}, ${formatMinor(x.end, base)}`} onClick={() => onMonth(x.month)}>
            <i style={{ height: `calc((100% - 24px) * ${x.end < 0 ? 0.04 : Math.max(0.04, x.end / max)})` }} />
            <span aria-hidden="true">{longMonth(x.month)[0]}</span>
          </button>
        ))}
      </div>
      {line(i === 0 ? "In the bank today" : `In the bank at the start of ${longMonth(m.month)}`, start, start < 0 ? "−" : "")}
      {m.income !== 0 && line("Comes in", m.income, "+")}
      {m.noIncome && <div className="ov-kv"><span className="ov-warn">No income set</span><span /></div>}
      {m.owed !== 0 && line(m.owed > 0 ? "People pay you back" : "You pay people back", m.owed, m.owed > 0 ? "+" : "−")}
      {m.obligations !== 0 && (named ? items.map((x, n) => <div key={n} className="ov-kv"><span>{x.name}, {labelShort(x.date)}</span><span>−{formatMinor(x.amount, base)}</span></div>) : line("Scheduled payments", m.obligations, "−"))}
      {m.cards !== 0 && line("Card bills", m.cards, m.cards > 0 ? "−" : "+")}
      {m.variable !== 0 && line(i === 0 ? `Usual spending, last ${daysLeft} ${daysLeft === 1 ? "day" : "days"}` : "Usual spending", m.variable, "−")}
      {!fc.basis && <p className="ov-note">Everyday spending is not in it yet. It needs one full month of entries.</p>}
      {later.length > 0 && (
        <p className="ov-msg">
          Your {formatMinor(total, base)} {later.length === 1 ? "card bill leaves" : "card bills leave"} the bank {later.every((s) => s.due === later[0]!.due) ? `on ${labelShort(later[0]!.due)}` : `from ${labelShort(later.map((s) => s.due).sort()[0]!)}`}, so {later.length === 1 ? "it is" : "they are"} not taken off until {longMonth(later.map((s) => s.due).sort()[0]!)}.
        </p>
      )}
      <div className="ov-rows">
        <LinkRow label="All 12 months" onClick={() => go2("months")} />
        <LinkRow label="Salary" value={salary ? `${formatMinor(salary, base)} a month` : "Not set"} onClick={() => go2("salary")} />
      </div>
    </div>
  );
}
