import { useState } from "react";
import { labelShort, today } from "../../data/dates";
import { formatMinor, parseMinor, splitEvenly } from "../../data/money";
import { hasName, payerForMode } from "../../data/splitForm";
import { myShare } from "../../data/splits";
import { MoneyInput } from "../../ui/MoneyInput";
import { Segmented } from "../../ui/Segmented";
import { MODE_LABEL } from "../../ui/splitLabels";
import { modesFor, splitShape } from "./splitPreview";
import { FREQ, type useExpenseForm } from "./useExpenseForm";

const EVERY = { weekly: "Week", monthly: "Month", yearly: "Year" } as const;
const KIND = { recurring: "Recurring", installment: "Installments" } as const;

type Tab = "Split" | "Repeat";

/** Split or repeat, opened from the Add screen in place of the number keys. Both can be set; a tick shows which is. */
export function SplitRepeat({ f, tab, onTab, onDone, currency, splitOnly }: { splitOnly?: boolean; f: ReturnType<typeof useExpenseForm>; tab: Tab; onTab: (t: Tab) => void; onDone: () => void; currency: string }) {
  const { kind, setKind, paidBy, mode, names, newName, setNewName, custom, setCustom, kept, picks } = f;
  const [adding, setAdding] = useState(false);

  // Picking someone turns the split on; unpicking the last one turns it off.
  const tap = (n: string) => {
    const last = hasName(names, n) && picks.length === 1 && !kept.length;
    f.tap(n);
    f.setSplit(!last);
    if (last) { f.setPaidBy("me"); f.setMode("half"); }
  };
  const add = () => {
    if (!newName.trim()) return;
    f.add();
    f.setSplit(true);
    setAdding(false);
  };

  const each = kind === "installment" ? " each payment" : "";
  const preview = f.split ? f.preview : undefined;
  const shape = f.split && mode === "custom" ? splitShape({ names, paidBy, mode, custom, kept }, f.amount, currency, f.people, kind, f.count) : undefined;
  const mine = shape && !("error" in shape) ? formatMinor(myShare(shape.perPayment, shape.split), currency) : undefined;

  const count = Number(f.count);
  const total = parseMinor(f.amount, currency);
  const per = total && Number.isInteger(count) && count >= 2 ? splitEvenly(total, count)[0] : undefined;

  return (
    <div className="ap-panel">
      <div className="ap-tabs">
        {splitOnly ? <b>Split</b> : <Segmented label="Split or repeat" value={tab} options={["Split", "Repeat"] as const} onChange={onTab}
          labels={{ Split: f.split && picks.length ? "✓ Split" : "Split", Repeat: kind !== "one-off" ? "✓ Repeat" : "Repeat" }} />}
        <button type="button" className="ap-link" onClick={onDone}>Done</button>
      </div>

      {tab === "Split" ? (
        <>
          <span className="ap-lab">With</span>
          <div className="picks">
            {f.chips.map((n) => {
              const on = hasName(names, n);
              return <button key={n.toLowerCase()} type="button" className={on ? "pick on" : "pick"} aria-pressed={on} onClick={() => tap(n)}>{n}</button>;
            })}
            <button type="button" className="pick more" aria-expanded={adding} onClick={() => setAdding(!adding)}>New person</button>
          </div>
          {adding && (
            <div className="addpick">
              <input aria-label="New person" placeholder="New person" enterKeyHint="done" autoFocus value={newName} onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
              <button type="button" className="btn ghost sm" disabled={!newName.trim()} onClick={add}>Add</button>
            </div>
          )}

          {/* Drawn without Paid by once the shares are typed in by hand and I paid. */}
          {picks.length > 0 && !(mode === "custom" && paidBy === "me") && (
            <>
              <span className="ap-lab">Paid by</span>
              <div className="picks" role="radiogroup" aria-label="Paid by">
                {[["me", "Me"] as const, ...picks].map(([k, n]) => (
                  <button key={k} type="button" role="radio" aria-checked={k === paidBy} className={k === paidBy ? "pick on" : "pick"} onClick={() => f.pickPayer(k)}>{n}</button>
                ))}
              </div>
            </>
          )}

          <span className="ap-lab">How</span>
          <Segmented label="How" value={mode} options={modesFor(paidBy)} labels={MODE_LABEL} onChange={(m) => { f.setMode(m); f.setPaidBy(payerForMode(m, paidBy, names, kept)); }} />

          {mode === "custom" && paidBy !== "me" && (
            <label className="ap-row"><span>You owe</span><MoneyInput value={custom.me ?? ""} onChange={(v) => setCustom({ ...custom, me: v })} currency={currency} /></label>
          )}
          {mode === "custom" && picks.filter(([k]) => k !== paidBy).map(([k, n]) => (
            <label className="ap-row" key={k}><span>{n} owes</span><MoneyInput value={custom[k] ?? ""} onChange={(v) => setCustom({ ...custom, [k]: v })} currency={currency} /></label>
          ))}

          {preview && (
            <div className="ap-result" aria-live="polite">
              {"error" in preview ? <p className="err">{preview.error}</p>
                : mode === "custom" && paidBy === "me" && mine ? <p>Your part is {mine}{each}</p>
                : preview.lines.map((l) => <p key={l}>{l}</p>)}
            </div>
          )}
        </>
      ) : (
        <>
          <span className="ap-lab">Kind</span>
          {/* Tapping the picked kind again turns repeating off. */}
          <Segmented label="Kind" value={kind} options={["recurring", "installment"] as const} labels={KIND} onChange={(k) => setKind(k === kind ? "one-off" : (k as "recurring" | "installment"))} />
          {kind !== "one-off" && (
            <>
              <span className="ap-lab">Every</span>
              <Segmented label="Every" value={f.freq} options={FREQ} labels={EVERY} onChange={f.setFreq} />
              {kind === "installment" ? (
                <>
                  <label className="ap-row"><span>Payments<small>First one {f.date === today() ? "today" : labelShort(f.date)}</small></span>
                    <input className="ap-count" inputMode="numeric" value={f.count} onChange={(e) => f.setCount(e.target.value)} /></label>
                  <div className="ap-row last"><span>Each payment<small>The amount above is the total</small></span><b>{per === undefined ? "" : formatMinor(per, currency)}</b></div>
                </>
              ) : (
                <label className="ap-row last"><span>Ends<small>First one {f.date === today() ? "today" : labelShort(f.date)}</small></span>
                  <input type="date" value={f.end} onChange={(e) => f.setEnd(e.target.value)} /></label>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
