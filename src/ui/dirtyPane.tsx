import { useEffect, type MutableRefObject } from "react";

/**
 * Editing in place asks before changes are lost. "Changes" means any field typed in or control tapped in
 * `pane`. Saving is not losing changes, so a submit clears the mark.
 */
export function useDirtyPane(pane: HTMLElement | null, dirty: MutableRefObject<boolean>) {
  useEffect(() => {
    if (!pane) return;
    const mark = () => { dirty.current = true; };
    const tap = (e: Event) => { const b = (e.target as HTMLElement).closest("button"); if (b && b.closest("form") && b.getAttribute("type") !== "submit" && !b.hasAttribute("data-nodirty")) dirty.current = true; };
    const saved = () => { dirty.current = false; };
    pane.addEventListener("input", mark);
    pane.addEventListener("change", mark);
    pane.addEventListener("click", tap);
    pane.addEventListener("submit", saved);
    return () => { pane.removeEventListener("input", mark); pane.removeEventListener("change", mark); pane.removeEventListener("click", tap); pane.removeEventListener("submit", saved); };
  }, [pane, dirty]);
}

export function DiscardAsk({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  return (
    <div className="discard lg-discard" role="alert">
      <span>Discard changes?</span>
      <button type="button" className="btn ghost sm" onClick={onKeep}>Keep editing</button>
      <button type="button" className="btn sm" onClick={onDiscard}>Discard</button>
    </div>
  );
}
