import { useEffect, useRef } from "react";
import { padPress, type PadKey } from "./padPress";

const KEYS: PadKey[] = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];

/**
 * The app's own number keys. Holds no state: `value` is the plain amount ("1250.5"), as MoneyInput's.
 * A real keyboard types into it too (digits, point, Backspace; Return calls `onEnter`), except while a
 * field has focus or a sheet is open.
 */
export function NumberPad({ value, onChange, decimals, maxDigits, onEnter }: { value: string; onChange: (v: string) => void; decimals: number; maxDigits?: number; onEnter?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef({ value, onChange, decimals, maxDigits, onEnter });
  now.current = { value, onChange, decimals, maxDigits, onEnter };
  // Keys can arrive faster than React re-renders, so each press builds on the last one.
  const press = (k: PadKey) => {
    const n = now.current;
    const next = padPress(n.value, k, n.decimals, n.maxDigits);
    if (next === n.value) return;
    n.value = next;
    n.onChange(next);
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || document.querySelector(".scrim")) return;
      // Locked while offline and read-only, like the buttons, and while the app is covered.
      if (box.current?.closest("fieldset:disabled, [inert]")) return;
      const el = e.target as HTMLElement;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return;
      if (/^[0-9.]$/.test(e.key)) press(e.key as PadKey);
      else if (e.key === "Backspace") press("del");
      else if (e.key === "Enter" && el === document.body) now.current.onEnter?.();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  return (
    <div ref={box} className="numpad" role="group" aria-label="Number keys">
      {KEYS.map((k) => k === "del" ? (
        <button key={k} type="button" className="fn" aria-label="Delete last digit" onClick={() => press(k)}>
          <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6h11v12H9l-6-6zM12 9.5l5 5M17 9.5l-5 5" /></svg>
        </button>
      ) : (
        <button key={k} type="button" aria-label={k === "." ? "Point" : undefined} onClick={() => press(k)}>{k}</button>
      ))}
    </div>
  );
}
