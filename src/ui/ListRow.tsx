import type { ReactNode } from "react";
import { NextIcon } from "./icons";
import { categoryTone } from "./categoryColor";

/**
 * One line of a list: a title with a small line under it, and a figure on the right with an optional small
 * line. With `onClick` it is a button. `category` adds its colour dot before the small line.
 */
export function ListRow({ title, sub, category, value, valueSub, chevron, onClick, className }: {
  title: ReactNode;
  sub?: ReactNode;
  category?: string;
  value?: ReactNode;
  valueSub?: ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const body = (
    <>
      <span className="li-main">
        <span className="li-title">{title}</span>
        {(sub || category) && <span className="li-sub">{category && <i className={`dot tone-${categoryTone(category)}`} aria-hidden="true" />}{sub}</span>}
      </span>
      {value !== undefined && <span className="li-value">{value}{valueSub && <small>{valueSub}</small>}</span>}
      {chevron && <span className="li-chev" aria-hidden="true"><NextIcon /></span>}
    </>
  );
  const cls = className ? `li ${className}` : "li";
  return onClick ? <button type="button" className={cls} onClick={onClick}>{body}</button> : <div className={cls}>{body}</div>;
}
