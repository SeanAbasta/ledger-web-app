import { useEffect, useState } from "react";
import { getSettings, list } from "../../data/collections";
import { today } from "../../data/dates";
import { formatMinor } from "../../data/money";
import { loadAllEntries, loadEntries } from "../../data/months";
import { ledgerItems } from "../../data/rules";
import { summarize } from "../../data/summary";
import type { LedgerStore } from "../../data/db";
import { DownIcon } from "../../ui/icons";
import { useLedger } from "../../ui/Ledger";
import { Menu } from "../../ui/Menu";
import { useNav } from "../../ui/nav";
import { ScreenHeader } from "../../ui/ScreenHeader";
import { useShell } from "../../ui/shell";
import { useSync } from "../../ui/Sync";
import { useToast } from "../../ui/Toast";
import { useKeyboardInset } from "../../ui/useKeyboardInset";
import { LedgerAside } from "../ledger/LedgerAside";
import { TransferForm } from "../ledger/TransferForm";
import { AddExpense } from "./AddExpense";
import { FirstRun } from "./FirstRun";
import { IncomeForm } from "./IncomeForm";
import { useAddMemory } from "./memory";
import { draftOf, keep, resume } from "./unsaved";
import type { SavedNote } from "./useExpenseForm";

const KINDS = ["Expense", "Income", "Transfer"] as const;
type AddKind = (typeof KINDS)[number];
/** What the menu offers: the kinds of entry, and "Trip", which opens Plan a trip in Travel. */
const MENU = [...KINDS, "Trip"] as const;

/** What has been spent today, as the Ledger counts it (my share, today only). */
async function spentToday(store: LedgerStore): Promise<string> {
  const t = today();
  const [entries, rules, all, s] = await Promise.all([loadEntries(store, t, t), list(store, "rules"), loadAllEntries(store), getSettings(store)]);
  return formatMinor(summarize(ledgerItems(entries, rules, t, t), s.baseCurrency, t, t, all).total, s.baseCurrency);
}

/**
 * The Add tab: one form at a time, picked from the title. Each is its own form. After a save it stays here
 * and the saved bar names what was saved, so several can be logged in a row; only a plan that starts later
 * opens the Ledger at once. Undo takes the item back out and returns its values to the form.
 */
export function AddScreen() {
  const nav = useNav();
  const { unsaved, refill, putBack, taken } = useAddMemory();
  const { openSetup } = useShell();
  const { readOnly } = useSync();
  const { store } = useLedger();
  const { show } = useToast();
  // Undo puts its values back once. Otherwise Add opens with what was typed and not saved when it was left.
  const [pending, setPending] = useState(() => (refill && !refill.taken ? refill.draft : resume(unsaved.current)));
  useEffect(() => {
    if (!pending) return;
    taken();
    setPending(undefined);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Save stays above the phone keyboard.
  useKeyboardInset(true);
  const kind = (nav.screen.sub as AddKind | undefined) ?? pending?.kind ?? "Expense";
  // The kind stays put once shown, whatever is typed in another form since.
  useEffect(() => { if (!nav.screen.sub) nav.update({ sub: kind }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const setKind = (k: (typeof MENU)[number]) => (k === "Trip" ? nav.go({ tab: "Travel", sub: "plan" }) : nav.update({ sub: k }));

  const done = async (s?: SavedNote) => {
    if (!s) return;
    // Nothing stays focused after a save (Return in a field would keep the phone keyboard up).
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (s.open) nav.go({ tab: "Ledger", date: s.date, notice: s.message });
    const { undo, draft } = s;
    const sub = s.sub ?? (draft?.kind === "Expense" && s.date === today() && !s.open ? `Today so far ${await spentToday(store)}` : undefined);
    show({ message: s.toast ?? s.message, sub, undo: undo && draft ? async () => { await undo(); putBack(draft); nav.open({ tab: "Add" }); } : undefined });
  };
  const draft = pending?.kind === kind ? pending : draftOf(unsaved.current, kind);
  const n = refill?.n ?? 0;
  const openAccounts = () => nav.go({ tab: "Settings", sub: "accounts" });

  return (
    <>
      <ScreenHeader title={
        <div className="addtitle">
          <h1 className="visually-hidden">{kind}</h1>
          <Menu label={`Kind of entry: ${kind}`} value={kind} options={MENU} onPick={setKind}>
            <span aria-hidden="true">{kind}</span><DownIcon />
          </Menu>
        </div>
      } />
      <section className="body">
        <fieldset className="plain addlock" disabled={readOnly}>
          <div className="addcol tabfade">
            <FirstRun onAccount={openAccounts} onSync={openSetup} onSalary={() => { nav.go({ tab: "Overview", sub: "salary" }); }} />
            {kind === "Expense" ? <AddExpense key={`e${n}`} onDone={(s) => void done(s)} draft={draft?.kind === "Expense" ? draft.fields : undefined} onDraft={(f) => { unsaved.current = keep(unsaved.current, { kind: "Expense", fields: f }); }} />
              : kind === "Income" ? <IncomeForm key={`i${n}`} onDone={(s) => void done(s)} draft={draft?.kind === "Income" ? draft.fields : undefined} onDraft={(f) => { unsaved.current = keep(unsaved.current, { kind: "Income", fields: f }); }} />
              : <TransferForm key={`t${n}`} onDone={(s) => void done(s)} onOpenSettings={openAccounts} draft={draft?.kind === "Transfer" ? draft.fields : undefined} onDraft={(f) => { unsaved.current = keep(unsaved.current, { kind: "Transfer", fields: f }); }} />}
          </div>
          <LedgerAside />
        </fieldset>
      </section>
    </>
  );
}
