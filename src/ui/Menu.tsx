import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A short list to pick from, opened by a button (the Add title, Overview's month). Closes on a pick,
 * Escape or a tap outside, and gives focus back to its button. Up and Down move through it.
 */
export function Menu<T extends string>({ label, value, options, onPick, children, className }: {
  /** The button's name for assistive tech. */
  label: string;
  value: T;
  options: readonly T[];
  onPick: (v: T) => void;
  /** What the button shows. */
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = () => [...(box.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];
  const close = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    if (!open) return;
    (box.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? items()[0])?.focus({ preventScroll: true });
  }, [open]);
  return (
    <div ref={box} className={className ? `menubox ${className}` : "menubox"} onKeyDown={(e) => {
      if (!open) return;
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const all = items();
      const i = all.indexOf(document.activeElement as HTMLButtonElement);
      all[(i + (e.key === "ArrowDown" ? 1 : all.length - 1)) % all.length]?.focus();
    }}>
      <button ref={button} type="button" className="menubtn" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>{children}</button>
      {open && (
        <>
          <div className="scrim menuscrim" onClick={close} />
          <div className="menu" role="menu">
            {options.map((o) => (
              <button key={o} type="button" role="menuitemradio" aria-checked={o === value} onClick={() => { close(); onPick(o); }}>{o}</button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
