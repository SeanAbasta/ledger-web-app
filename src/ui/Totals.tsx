import { useLayoutEffect, useRef } from "react";

export interface Total<K extends string> {
  key: K;
  label: string;
  value: string;
  /** A little wider (the month). */
  wide?: boolean;
}

/** The row of tappable totals (Today, This week, This month): the picked one is filled. */
export function Totals<K extends string>({ items, selected, onSelect, label }: { items: Total<K>[]; selected?: K; onSelect?: (k: K) => void; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => fitWide(box.current);
    fit();
    void globalThis.document?.fonts?.ready.then(fit);
    if (typeof ResizeObserver === "undefined" || !box.current) return;
    const seen = new ResizeObserver(fit);
    seen.observe(box.current);
    return () => seen.disconnect();
  });
  return (
    <div ref={box} className="totals" role="group" aria-label={label}>
      {items.map((t) => (
        <button key={t.key} type="button" className={`total${t.wide ? " wide" : ""}${t.key === selected ? " on" : ""}`} aria-pressed={t.key === selected} onClick={() => onSelect?.(t.key)}>
          <small>{t.label}</small><b>{t.value}</b>
        </button>
      ))}
    </div>
  );
}

/** The month's figure steps down, only when it needs to, so it keeps 10 px clear on each side of its tile. */
function fitWide(row: HTMLElement | null) {
  const tile = row?.querySelector<HTMLElement>(".total.wide");
  const figure = tile?.querySelector<HTMLElement>("b");
  if (!tile || !figure) return;
  figure.style.fontSize = "";
  const room = tile.clientWidth - 20;
  const width = figure.offsetWidth;
  if (room > 0 && width > room) figure.style.fontSize = `${(parseFloat(getComputedStyle(figure).fontSize) * room) / width}px`;
}
