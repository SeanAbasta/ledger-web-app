import { useEffect, useRef, useState } from "react";
import { today, labelShort } from "../../data/dates";
import { budgetLeft, tripEnd, tripPhase, tripTotals } from "../../data/tripMath";
import { formatMinor } from "../../data/money";
import type { Trip } from "../../data/schema";
import { DiscardAsk, useDirtyPane } from "../../ui/dirtyPane";
import { useLeaveGuard } from "../../ui/leaveGuard";
import { useNav } from "../../ui/nav";
import { ScreenHeader } from "../../ui/ScreenHeader";
import { useSync } from "../../ui/Sync";
import { useToast } from "../../ui/Toast";
import { useWide } from "../../ui/useWide";
import { AddExpense } from "../add/AddExpense";
import { TripList } from "./Travel";
import { TripForm } from "./TripForm";
import { TripExpense } from "./TripExpense";
import { TripView } from "./TripView";
import { useTravelData } from "./travelData";

/** "Dec 24 to 28" within a month, "Nov 29 to Dec 3" across two. */
export function tripDates(t: Pick<Trip, "start" | "days">): string {
  if (t.days === 1) return labelShort(t.start);
  const end = tripEnd(t);
  const last = end.slice(0, 7) === t.start.slice(0, 7) ? String(Number(end.slice(8))) : labelShort(end);
  return `${labelShort(t.start)} to ${last}`;
}

/** The first line beside a trip's name: where it stands. */
export function tripWhen(t: Trip, on: string): string {
  if (t.status === "concluded") return "Finished";
  const p = tripPhase(t, on);
  if (p.kind === "during") return `Day ${p.day} of ${t.days}`;
  if (p.kind === "after") return "Ended";
  return p.days === 1 ? "Starts tomorrow" : `Starts in ${p.days} days`;
}

/**
 * Travel. The screen description says what is shown: the list (no id), one trip (id), "plan", "edit"
 * or "add" (both with the trip's id). A computer keeps the list or the trip's figures on the left.
 */
export function TravelScreen() {
  const { screen, go, open, back, update, canBack } = useNav();
  const data = useTravelData();
  const { readOnly } = useSync();
  const { show } = useToast();
  const wide = useWide();
  const trip = data?.trips.find((t) => t.id === screen.id);
  const sub = screen.sub;

  // One trip is running today: open it straight away (the person is logging). Back then shows the list,
  // which is marked so it does not jump in again.
  const auto = useRef(false);
  useEffect(() => {
    if (!data || auto.current || screen.id || sub || canBack) return;
    auto.current = true;
    const running = data.trips.filter((t) => t.status === "open" && tripPhase(t, today()).kind === "during");
    if (running.length !== 1) return;
    update({ sub: "list" });
    go({ tab: "Travel", id: running[0]!.id });
  }, [data, screen.id, sub, canBack, update, go]);

  // Leaving an expense being edited with changes asks first, as the Ledger does.
  const dirty = useRef(false);
  const [pane, setPane] = useState<HTMLElement | null>(null);
  const [discard, setDiscard] = useState<{ go: () => void }>();
  useDirtyPane(pane, dirty);
  useLeaveGuard((go) => {
    if (sub !== "item" || !dirty.current) return false;
    setDiscard({ go });
    return true;
  });
  const asks = discard && <DiscardAsk onKeep={() => setDiscard(undefined)} onDiscard={() => { const go = discard.go; setDiscard(undefined); dirty.current = false; go(); }} />;

  const leave = () => (canBack ? back() : open({ tab: "Travel", sub: "list" }));
  // The list is marked as it is left, so Back to it stays on it.
  const plan = () => { update({ sub: "list" }); go({ tab: "Travel", sub: "plan" }); };
  const show_ = (id: string) => { update({ sub: "list" }); go({ tab: "Travel", id }); };
  // Saved or deleted: nothing to lose.
  const saved = () => { dirty.current = false; leave(); };
  const planned = (t: Trip) => go({ tab: "Travel", id: t.id }, { replace: true });
  const locked = readOnly;

  if (!data) return <ScreenHeader title="Travel" />;

  const list = <TripList data={data} onOpen={show_} onPlan={plan} locked={locked} />;
  // An expense being edited (its own page on a phone, the right side on a computer).
  const editing = sub === "item" && trip?.status === "open" ? data.items.find((i) => i.id === screen.item && i.tripId === trip.id && !i.refund) : undefined;
  const form = sub === "plan" ? <TripForm onDone={planned} />
    : sub === "edit" && trip?.status === "open" ? <TripForm trip={trip} onDone={leave} />
    : undefined;

  if (form) {
    const title = sub === "plan" ? "Plan a trip" : "Edit trip";
    return (
      <>
        <ScreenHeader title={title} onBack={leave} />
        <section className="body">
          {wide ? (
            <div className="travelwide">
              <div className="travelside"><h1 className="traveltitle">Trips</h1><TripList data={data} onOpen={show_} onPlan={plan} locked={locked} quiet /></div>
              <section className="travelpane" aria-label={title}>
                <div className="traveltitle formtitle"><h1>{title}</h1><button type="button" className="sheetlink" onClick={leave}>Cancel</button></div>
                <fieldset className="plain" disabled={locked}>{form}</fieldset>
              </section>
            </div>
          ) : <div className="travelcol"><fieldset className="plain formlock" disabled={locked}>{form}</fieldset></div>}
        </section>
      </>
    );
  }

  if (!trip) {
    return (
      <>
        <ScreenHeader title="Travel" noBack />
        <section className="body">
          <div className="travelcol">
            {list}
          </div>
        </section>
      </>
    );
  }

  const when = <span className="tripwhen">{tripWhen(trip, today())}<br />{tripDates(trip)}</span>;

  if (sub === "add" && trip.status === "open") {
    const items = data.items.filter((i) => i.tripId === trip.id);
    const left = budgetLeft(trip, tripTotals(trip, items, data.base));
    const word = left === undefined ? undefined : `${formatMinor(Math.abs(left), data.base)} ${left < 0 ? "over" : "left"}`;
    return (
      <>
        <ScreenHeader title={trip.name} onBack={leave}>{word && <span className="tripwhen">{word}</span>}</ScreenHeader>
        <section className="body">
          <fieldset className="plain addlock" disabled={locked}>
            <div className="addcol tripadd">
              <AddExpense trip={{ trip }} onDone={(s) => { if (s) show({ message: s.toast ?? s.message, sub: s.sub, undo: s.undo }); }} />
            </div>
          </fieldset>
        </section>
      </>
    );
  }

  if (editing && !wide) {
    return (
      <>
        <ScreenHeader title="Edit expense" onBack={leave} />
        <section className="body lg-edit">
          <div ref={setPane}>
            {asks}
            <fieldset className="plain" disabled={locked}>
              <TripExpense key={editing.id} trip={trip} item={editing} data={data} onDone={saved} />
            </fieldset>
          </div>
        </section>
      </>
    );
  }

  return (
    <>
      <ScreenHeader title={trip.name} onBack={leave}>{when}</ScreenHeader>
      <section className="body">
        <TripView key={trip.id} trip={trip} data={data} wide={wide} when={when} locked={locked}
          editing={editing} onCloseItem={leave} onItemDone={saved} asks={asks} paneRef={setPane}
          onItem={(item) => go({ tab: "Travel", id: trip.id, sub: "item", item })}
          onBack={leave}
          onAdd={() => go({ tab: "Travel", id: trip.id, sub: "add" })}
          onEdit={() => go({ tab: "Travel", id: trip.id, sub: "edit" })}
          onDeleted={() => open({ tab: "Travel", sub: "list" })}
          onShowInLedger={() => go({ tab: "Ledger", sub: "trip", id: trip.id })} />
      </section>
    </>
  );
}
