import { useEffect, useRef, useState } from "react";
import { getSettings, list } from "../../data/collections";
import { CURRENCIES } from "../../data/currencies";
import { today } from "../../data/dates";
import { formatMinor, parseMinor } from "../../data/money";
import type { Account, Settings, Trip } from "../../data/schema";
import { DEFAULT_SETTINGS } from "../../data/schema";
import { addTrip, updateTrip } from "../../data/tripOps";
import { AccountOptions } from "../../ui/AccountOptions";
import { useLedger } from "../../ui/Ledger";
import { dateWord, PickDate } from "../add/parts";
import { MoneyInput } from "../../ui/MoneyInput";

type Row = { currency: string; rate: string };

// What was typed on "Plan a trip" and not saved yet, kept while another room is open (like the other kinds).
// Nothing is stored: it lasts until the trip is planned or the page is reloaded.
let kept: { name: string; start: string; days: string; budget: string; accountId: string; currency: string; rows: Row[] } | undefined;

/**
 * Plan a trip or edit an open one (both a screen in Travel). A trip is a name, a start and a
 * number of days, an overall budget in the base currency, the card new expenses start on, and an estimated
 * rate for each foreign currency. The rates are only estimates: the statement amount replaces them.
 */
export function TripForm({ trip, onDone }: { trip?: Trip; onDone: (t: Trip) => void }) {
  const { store, changed } = useLedger();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [name, setName] = useState(trip?.name ?? kept?.name ?? "");
  const [start, setStart] = useState(trip?.start ?? kept?.start ?? today());
  const [days, setDays] = useState(String(trip?.days ?? kept?.days ?? 7));
  const [budget, setBudget] = useState(trip ? "" : kept?.budget ?? "");
  const [accountId, setAccountId] = useState(trip?.accountId ?? kept?.accountId ?? "");
  const [rows, setRows] = useState<Row[]>(trip ? Object.entries(trip.rates).map(([currency, rate]) => ({ currency, rate })) : kept?.rows ?? []);
  const [currency, setCurrency] = useState(trip?.currency ?? kept?.currency ?? "");
  const [error, setError] = useState("");
  const saving = useRef(false);

  useEffect(() => {
    (async () => {
      const s = await getSettings(store);
      setSettings(s);
      setAccounts(await list(store, "accounts"));
      if (trip?.budget !== undefined) setBudget(formatMinor(trip.budget, s.baseCurrency).replace(/[^\d.]/g, ""));
    })();
  }, [store, trip]);

  useEffect(() => {
    if (trip) return;
    kept = name.trim() || budget.trim() ? { name, start, days, budget, accountId, currency, rows } : undefined;
  });
  const base = settings.baseCurrency;
  const foreign = [...new Set(CURRENCIES.filter((c) => c !== base))];
  // The trip's own currency leads the rate list; more can be added.
  const rateRows: Row[] = currency && currency !== base && !rows.some((r) => r.currency === currency) ? [{ currency, rate: "" }, ...rows] : rows;
  const setRate = (c: string, rate: string) => setRows(rateRows.map((r) => (r.currency === c ? { ...r, rate } : r)));
  const dropRate = (c: string) => setRows(rateRows.filter((r) => r.currency !== c));
  const addRow = () => {
    const next = foreign.find((c) => !rateRows.some((r) => r.currency === c));
    if (next) setRows([...rateRows, { currency: next, rate: "" }]);
  };
  const pickRowCurrency = (old: string, c: string) => setRows(rateRows.map((r) => (r.currency === old ? { ...r, currency: c } : r)));

  async function save() {
    if (saving.current) return;
    saving.current = true;
    setError("");
    try {
      if (!name.trim()) return setError("Name the trip");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return setError("Pick a start date");
      const n = Number(days);
      if (!Number.isInteger(n) || n < 1) return setError("Days must be 1 or more");
      let cap: number | undefined;
      if (budget.trim()) {
        cap = parseMinor(budget, base) ?? undefined;
        if (cap === undefined) return setError("Enter a budget amount");
      }
      const rates: Record<string, string> = {};
      for (const r of rateRows) {
        if (!r.rate.trim() && r.currency !== currency) continue;
        if (!/^\d+(\.\d+)?$/.test(r.rate)) return setError(`Enter an estimated rate for ${r.currency}`);
        rates[r.currency] = r.rate;
      }
      const input = { name, start, days: n, budget: cap, accountId: accountId || undefined, currency: currency || undefined, rates };
      const saved = trip ? await updateTrip(store, trip.id, input) : await addTrip(store, input);
      changed();
      if (!trip) kept = undefined;
      onDone(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      saving.current = false;
    }
  }

  const baseWord = base === "PHP" ? "Pesos" : base;
  return (
    <form className="tripform" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label className="setf"><span className="m">Where</span><input className="text" value={name} onChange={(e) => { setName(e.target.value); if (error === "Name the trip") setError(""); }} placeholder="Where are you going?" autoFocus={!trip} enterKeyHint="next" /></label>
      <div className="setf"><span className="m">Starts</span><PickDate label="Starts" value={start} onChange={setStart} shown={start ? dateWord(start) : "Pick a date"} /></div>
      <label className="setf"><span className="m">Days</span><input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></label>
      <label className="setf"><span className="m">Budget<small>In {base === "PHP" ? "pesos" : base}, for the whole trip. Optional</small></span><MoneyInput style={{ width: `max(100px, ${budget.length + Math.floor(budget.length / 3) + 1}ch)` }} value={budget} onChange={setBudget} currency={base} /></label>
      {accounts.length > 0 && (
        <label className="setf"><span className="m">Card<small>New expenses start here</small></span>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">None</option>
            <AccountOptions accounts={accounts} />
          </select></label>
      )}
      <label className="setf"><span className="m">Currency</span>
        <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="">{base}</option>
          {foreign.map((c) => <option key={c}>{c}</option>)}
        </select></label>
      {rateRows.map((r) => (
        <div className="setf" key={r.currency}>
          <span className="m">{baseWord} for 1 {r.currency}<small>An estimate until the statement comes</small></span>
          {r.currency !== currency && (
            <>
              <select className="ratecur" aria-label="Currency" value={r.currency} onChange={(e) => pickRowCurrency(r.currency, e.target.value)}>
                {foreign.filter((c) => c === r.currency || !rateRows.some((x) => x.currency === c)).map((c) => <option key={c}>{c}</option>)}
              </select>
              <button type="button" className="link" aria-label={`Remove ${r.currency}`} onClick={() => dropRate(r.currency)}>Remove</button>
            </>
          )}
          <input aria-label={`${r.currency} rate`} inputMode="decimal" value={r.rate} onChange={(e) => setRate(r.currency, e.target.value)} />
        </div>
      ))}
      {rateRows.length < foreign.length && <button type="button" className="setrow add plainline" onClick={addRow}>Add another currency</button>}
      <div className="tripsave">
        {error && <p className="err" role="alert">{error}</p>}
        <button type="submit" className="sbtn fill big">{trip ? "Save" : "Save trip"}</button>
      </div>
    </form>
  );
}
