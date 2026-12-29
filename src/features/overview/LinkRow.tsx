import type { ReactNode } from "react";
import { NextIcon } from "../../ui/icons";

/** A line that leads somewhere: words, a figure, a chevron. */
export function LinkRow({ label, sub, value, onClick }: { label: ReactNode; sub?: ReactNode; value?: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="ov-link" onClick={onClick}>
      <span className="m">{label}{sub && <small>{sub}</small>}</span>
      {value !== undefined && <span className="a">{value}</span>}
      <span className="go" aria-hidden="true"><NextIcon /></span>
    </button>
  );
}
