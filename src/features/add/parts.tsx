import { labelDay, today } from "../../data/dates";
import { useEffect, useState, type FocusEvent, type ReactNode } from "react";
import { minorDigits } from "../../data/money";
import { MoneyInput } from "../../ui/MoneyInput";
import { formatMoney } from "../../ui/moneyFormat";
import { DownIcon } from "../../ui/icons";

/** Whether a text field has the iPhone keyboard up: the number keys step aside so Save stays in reach. */
export function useTyping() {
  const [typing, setTyping] = useState(false);
  const text = (t: EventTarget | null) => t instanceof HTMLInputElement && t.type !== "date" && t.type !== "file";
  // A field taken off the screen while it has focus says nothing, so look again after each render.
  useEffect(() => { if (typing && !text(document.activeElement)) setTyping(false); });
  return {
    typing,
    focusProps: {
      onFocus: (e: FocusEvent) => { if (text(e.target)) setTyping(true); },
      onBlur: (e: FocusEvent) => { if (text(e.target)) setTyping(false); },
    },
  };
}

/** Back to the amount: whatever field had the keyboard lets it go. */
export const closeKeyboard = () => {
  if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
};

/** The big amount and its currency. With the number keys it is read out as it changes; else it is a text box. */
export function AmountArea({ pad, value, onChange, currency, currencies, onCurrency, cursor, onTap, children }: {
  pad: boolean;
  value: string;
  onChange: (v: string) => void;
  currency: string;
  /** Without these the currency is shown, not picked (it follows the account). */
  currencies?: string[];
  onCurrency?: (c: string) => void;
  /** The number keys are typing into the amount. */
  cursor?: boolean;
  onTap?: () => void;
  /** The line under the amount (the rate of a foreign currency). */
  children?: ReactNode;
}) {
  const display = formatMoney(value, { decimals: minorDigits(currency) });
  const size = display.length > 11 ? " xlong" : display.length > 7 ? " long" : "";
  return (
    <div className={`ap-amt${children ? " lined" : ""}`}>
      <div className="ap-figbox">
        {pad ? (
          // A tap here brings the number keys back; they are buttons themselves, so nothing is keyboard-only.
          <div className="ap-figline" onClick={() => { closeKeyboard(); onTap?.(); }}>
            <output className={`ap-figure${display ? "" : " zero"}${size}`} aria-live="polite" aria-atomic="true">
              <span className="visually-hidden">Amount </span>{display || "0"}<span className="visually-hidden"> {currency}</span>
            </output>
            {cursor && <i className="ap-cursor" aria-hidden="true" />}
          </div>
        ) : (
          <MoneyInput className={`ap-input${size}`} aria-label="Amount" placeholder="0" value={value} onChange={onChange} currency={currency} autoFocus />
        )}
        {children}
      </div>
      {currencies && onCurrency
        ? <PickSelect label="Currency" className="ap-cur" value={currency} onChange={onCurrency} shown={currency}>{currencies.map((c) => <option key={c}>{c}</option>)}</PickSelect>
        : <span className="ap-cur">{currency}</span>}
    </div>
  );
}

/** A word with a small arrow that opens the phone's own picker: the real control lies over it, unseen. */
export function PickSelect({ label, value, onChange, shown, className, id, children }: { label: string; value: string; onChange: (v: string) => void; shown: ReactNode; className?: string; id?: string; children: ReactNode }) {
  return (
    <span className={className ? `pickt ${className}` : "pickt"}>
      <span className="pickt-word" aria-hidden="true">{shown}</span><DownIcon />
      <select id={id} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
    </span>
  );
}

/** What a date field reads: "Today", else the short date with its weekday, "Sun, Jan 10". */
export const dateWord = (d: string) => (d === today() ? "Today" : labelDay(d).replace(" ", ", "));

/** The date control everywhere: the words, with the browser's own picker opening on tap. */
export function PickDate({ label, value, onChange, shown = value ? dateWord(value) : "None", optional }: { label: string; value: string; onChange: (v: string) => void; shown?: string; optional?: boolean }) {
  return (
    <span className="pickt">
      <span className="pickt-word" aria-hidden="true">{shown}</span><DownIcon />
      <input type="date" aria-label={label} value={value} required={!optional} onChange={(e) => onChange(e.target.value)}
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* opens by itself where unsupported */ } }} />
    </span>
  );
}

/**
 * Save. Greyed until it can save; when the one thing missing can be fixed from here (`fix`), the button says
 * so and a tap goes there instead.
 */
export function SaveButton({ ready, fix, error }: { ready: boolean; fix?: { label: string; go: () => void }; error?: string }) {
  return (
    <div className="ap-save">
      {error && <p className="err" role="alert">{error}</p>}
      {/* Keeps the name field focused until the tap lands, so the button cannot move from under the finger. */}
      <button type={fix ? "button" : "submit"} className={ready && !fix ? "ap-savebtn" : "ap-savebtn off"} disabled={!ready && !fix}
        onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={fix?.go}>
        {fix?.label ?? "Save"}
      </button>
    </div>
  );
}

/** Opens a select the way a tap would, where the browser allows it; else just puts focus on it. */
export function openSelect(id: string) {
  const el = document.getElementById(id) as HTMLSelectElement | null;
  if (!el) return;
  el.focus();
  try { el.showPicker(); } catch { /* the field is focused and marked */ }
}
