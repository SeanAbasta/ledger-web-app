import type { ReactNode } from "react";
import { Sheet } from "../../ui/Sheet";

/** A short task in a sheet, as drawn: the title, Cancel beside it, then what to do. */
export function Ask({ title, cancel = "Cancel", locked, onClose, children }: { title: string; cancel?: string; locked?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Sheet locked={locked} onClose={onClose}>
      <div className="setsheet">
        <div className="setsheet-head">
          <h3>{title}</h3>
          <button type="button" className="link" onClick={onClose}>{cancel}</button>
        </div>
        {children}
      </div>
    </Sheet>
  );
}
