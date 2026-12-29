/** The top of a V3 sheet: its title, and Cancel or Done on the right. The h3 names the dialog. */
export function SheetHead({ title, action = "Cancel", onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="sheethead">
      <h3>{title}</h3>
      {onAction && <button type="button" className="sheetlink" onClick={onAction}>{action}</button>}
    </div>
  );
}
