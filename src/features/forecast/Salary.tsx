import { useState } from "react";
import { addMonths, labelMonth, monthStart } from "../../data/dates";
import { startAccount } from "../../data/defaults";
import { activeSalaryRule, salaryFor, setRepeat, setSalary, setSalaryAccount } from "../../data/income";
import { formatMinor, parseMinor } from "../../data/money";
import { isCard } from "../../data/schema";
import { useLedger } from "../../ui/Ledger";
import { loadLastUsed, rememberUsed } from "../../ui/lastUsed";
import { MoneyInput } from "../../ui/MoneyInput";
import { useSync } from "../../ui/Sync";
import { PickSelect } from "../add/parts";
import type { MoneyData } from "../comingUp/loadMoney";
import { Hero } from "../overview/Hero";

/** A month's salary box: shows commas while typing, saves when you leave the field or press Enter. */
function SalaryField({ initial, currency, onCommit }: { initial: string; currency: string; onCommit: (plain: string) => void }) {
  const [v, setV] = useState(initial);
  return <MoneyInput placeholder="Add" currency={currency} value={v} onChange={setV} onBlur={() => onCommit(v)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />;
}

/** Salary: the only place income is set for the forecast. */
export function Salary({ d }: { d: MoneyData }) {
  const { store, changed } = useLedger();
  const { readOnly } = useSync();
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState("");
  const [all, setAll] = useState(false);
  const { world: w, base, today: t } = d;
  const repeat = !!activeSalaryRule(w.rules, t);
  const banks = w.accounts.filter((a) => !isCard(a)); // salary never goes to a card
  // The account the next salary (this month on) is paid into; with none yet, a choice made here, else
  // the default (or last used) income account, else the first bank.
  const paidInto = Array.from({ length: 12 }, (_, i) => salaryFor(addMonths(monthStart(t), i), w.entries, w.rules)?.accountId).find((id) => banks.some((b) => b.id === id));
  const accountId = paidInto ?? (banks.some((b) => b.id === chosen) ? chosen : startAccount("income", w.settings.defaults, loadLastUsed(), banks) || banks[0]?.id || "");
  const months = Array.from({ length: all ? 12 : 5 }, (_, i) => addMonths(monthStart(t), i));
  const current = salaryFor(monthStart(t), w.entries, w.rules)?.amount;

  async function commit(month: string, text: string) {
    setError("");
    const cur = salaryFor(month, w.entries, w.rules)?.amount ?? null;
    const val = text.trim() === "" ? null : parseMinor(text, base);
    if (text.trim() !== "" && val === null) return setError("Enter a valid amount");
    if (val === cur) return;
    await setSalary(store, month, val, { base, accountId: accountId || banks[0]?.id });
    rememberUsed({ income: accountId });
    changed();
  }

  // Moves salary from this month on (the plan and manual entries); earlier months keep their account.
  async function pickAccount(id: string) {
    setError("");
    setChosen(id);
    await setSalaryAccount(store, id, { today: t });
    rememberUsed({ income: id });
    changed();
  }

  async function toggle(on: boolean) {
    setError("");
    try {
      await setRepeat(store, on, { today: t, base, accountId: accountId || banks[0]?.id });
      rememberUsed({ income: accountId });
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not change");
    }
  }

  return (
    <div className="ov-salary">
      {current ? <Hero minor={current} currency={base} word="a month" /> : <p className="ov-say">No salary set for this month.</p>}
      {/* Offline and read-only, only the Salary fields lock. */}
      <fieldset className="plain" disabled={readOnly}>
        <div className="ap-row"><span>Repeat every month</span>
          <button type="button" className={`toggle ${repeat ? "on" : ""}`} aria-pressed={repeat} aria-label="Repeat salary every month" onClick={() => void toggle(!repeat)}><i /></button></div>
        {banks.length > 0 && (
          <div className="ap-row"><span>Paid into</span>
            <PickSelect label="Paid into" value={accountId} onChange={(id) => void pickAccount(id)} shown={banks.find((b) => b.id === accountId)?.name ?? "Pick an account"}>
              {banks.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </PickSelect></div>
        )}
        <h2 className="ov-h2">A different amount for one month</h2>
        {months.map((m) => {
          const s = salaryFor(m, w.entries, w.rules);
          return (
            <label key={m + (s?.amount ?? "")} className="ap-row">
              <span>{labelMonth(m)}</span>
              <SalaryField currency={base} initial={s ? formatMinor(s.amount, base).replace(/[^\d.]/g, "") : ""} onCommit={(text) => void commit(m, text)} />
            </label>
          );
        })}
        {error && <p className="err" role="alert">{error}</p>}
      </fieldset>
      {!all && <button type="button" className="ap-link" onClick={() => setAll(true)}>Show all 12</button>}
      <p className="ov-note">Salary counts from the 1st of the month. A new account applies from this month on.</p>
    </div>
  );
}
