import { useState } from "react";
import { nameOf, upsert } from "../../data/collections";
import { addDays, labelDay } from "../../data/dates";
import { formatMinor } from "../../data/money";
import type { Occurrence } from "../../data/rules";
import { REMOVED_PERSON } from "../../data/splits";
import type { Person, Rule } from "../../data/schema";
import { Dock, Sheet } from "../../ui/Sheet";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { confirmLabel } from "../../ui/confirm";
import { useLedger } from "../../ui/Ledger";
import { OccurrenceForm } from "./OccurrenceForm";
import { PlanEditForm } from "./PlanEditForm";
import { SheetHead } from "../cards/SheetHead";
import { NextIcon } from "../../ui/icons";

/**
 * A generated recurring or installment payment: Change this payment (OccurrenceForm), Change the whole
 * plan (PlanEditForm: start, every, payments and total or end), Skip this one, End the plan.
 * Shared by the Ledger, Plans and a card's Installments. `people` should include removed ones (listAll)
 * so a split still names them.
 */
export function PlanSheet({ occ, rule, people, onClose, docked }: { occ: Occurrence; rule?: Rule; people: Person[]; onClose: () => void; docked?: boolean }) {
  // Docked: the Ledger's edit pane on wide screens.
  const Sheet_ = docked ? Dock : Sheet;
  const { store, changed } = useLedger();
  const [editing, setEditing] = useState<"payment" | "plan">();
  const personName = (id: string) => (id === "me" ? "me" : nameOf(id, people, REMOVED_PERSON));

  async function skip() {
    if (rule) await upsert(store, "rules", { ...rule, skipped: [...(rule.skipped ?? []), occ.date] });
    onClose();
    changed();
  }

  async function endSeries() {
    if (rule) await upsert(store, "rules", { ...rule, end: addDays(occ.date, -1) });
    onClose();
    changed();
  }

  if (editing) {
    if (!rule) return null;
    return editing === "plan" ? (
      <Sheet_ key="plan" locked onClose={onClose}>
        <SheetHead title="Change plan" onAction={onClose} />
        <PlanEditForm rule={rule} onDone={onClose} />
      </Sheet_>
    ) : (
      <Sheet_ key="edit" locked onClose={onClose}>
        <SheetHead title="Change payment" onAction={onClose} />
        <OccurrenceForm occ={occ} rule={rule} onDone={onClose} />
      </Sheet_>
    );
  }

  return (
    <Sheet_ locked onClose={onClose}>
      <SheetHead title={occ.note || occ.category || "Payment"} action="Done" onAction={onClose} />
      <p className="planwhen">
        {formatMinor(occ.amount, occ.currency)} on {labelDay(occ.date).replace(" ", ", ")}
        {occ.type === "installment" && `, ${occ.index} of ${occ.count}, ${formatMinor(occ.remainingAfter ?? 0, occ.currency)} left after`}
      </p>
      {occ.split && <p className="v3note">Split with {occ.split.shares.map((s) => personName(s.personId)).join(", ")}</p>}
      <div className="planopts">
        <button type="button" className="li" onClick={() => setEditing("payment")}><span className="li-main">Change this payment</span><span className="li-chev" aria-hidden="true"><NextIcon /></span></button>
        <button type="button" className="li" disabled={!rule} onClick={() => setEditing("plan")}><span className="li-main">Change the whole plan</span><span className="li-chev" aria-hidden="true"><NextIcon /></span></button>
        <ConfirmButton label="Skip this one" ask={confirmLabel("skip", occ)} onConfirm={() => void skip()} />
        <ConfirmButton danger label="End the plan" ask={confirmLabel("end", occ)} onConfirm={() => void endSeries()} />
      </div>
    </Sheet_>
  );
}
