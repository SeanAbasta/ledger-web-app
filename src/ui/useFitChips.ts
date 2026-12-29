import { useLayoutEffect, useRef } from "react";

/**
 * The one-row category list shows only chips that fit whole: the rest wait behind More, the picked one
 * always stays. `behind` is how many More already stands for; with `all` open nothing is hidden.
 */
export function useFitChips(behind: number, all: boolean) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = box.current;
    if (!row) return;
    const fit = () => {
      const list = row.querySelector<HTMLElement>(".ap-catlist");
      const more = row.querySelector<HTMLElement>(".ap-cat.more");
      if (!list) return;
      const chips = [...list.querySelectorAll<HTMLElement>(".ap-cat")];
      chips.forEach((c) => { c.hidden = false; });
      if (!more || all) return;
      more.hidden = behind === 0;
      let hidden = 0;
      if (list.scrollWidth > list.clientWidth) {
        more.hidden = false;
        for (let i = chips.length - 1; i >= 0 && list.scrollWidth > list.clientWidth; i--) {
          if (chips[i]!.getAttribute("aria-checked") === "true") continue;
          chips[i]!.hidden = true;
          hidden++;
        }
      }
      more.setAttribute("aria-label", `More categories, ${behind + hidden} more`);
    };
    fit();
    void globalThis.document?.fonts?.ready.then(fit);
    if (typeof ResizeObserver === "undefined") return;
    const seen = new ResizeObserver(fit);
    seen.observe(row);
    return () => seen.disconnect();
  });
  return box;
}
