import { labelShort, today } from "../../data/dates";
import { formatMinor } from "../../data/money";
import type { Trip } from "../../data/schema";
import { concludedTotal, tripPhase, tripTotals } from "../../data/tripMath";
import { CheckIcon, NextIcon } from "../../ui/icons";
import { tripDates } from "./TravelScreen";
import type { TravelData } from "./travelData";

/** Your trips: the ones under way or to come first, finished ones below, and "Plan a trip". */
export function TripList({ data, onOpen, onPlan, locked, quiet }: { data: TravelData; onOpen: (id: string) => void; onPlan: () => void; locked: boolean; quiet?: boolean }) {
  const open = data.trips.filter((t) => t.status === "open");
  const done = data.trips.filter((t) => t.status === "concluded");
  // Beside an open form (a computer) it steps back: the form's own button is the filled one.
  const plan = <button type="button" className={quiet ? "sbtn big" : "sbtn fill big"} disabled={locked} onClick={onPlan}>Plan a trip</button>;
  if (!data.trips.length) {
    return (
      <div className="tripempty">
        <p className="fig">No trips yet</p>
        <p className="mute">Track a trip in any currency. It joins your Ledger when you finish it.</p>
        {plan}
      </div>
    );
  }
  return (
    <div className="triplist">
      {open.length > 0 && <h2 className="seth">Now</h2>}
      {open.map((t) => <TripRow key={t.id} trip={t} data={data} onOpen={() => onOpen(t.id)} />)}
      <h2 className="seth">Finished</h2>
      {done.map((t) => <TripRow key={t.id} trip={t} data={data} onOpen={() => onOpen(t.id)} />)}
      {!done.length && <p className="mute">Trips you finish are kept here.</p>}
      <div className="triplist-foot">{plan}</div>
    </div>
  );
}

function TripRow({ trip, data, onOpen }: { trip: Trip; data: TravelData; onOpen: () => void }) {
  const items = data.items.filter((i) => i.tripId === trip.id);
  const t = tripTotals(trip, items, data.base);
  const concluded = trip.status === "concluded";
  const posted = data.posted.filter((e) => e.tripId === trip.id);
  const phase = tripPhase(trip, today());
  const state = concluded ? `${posted.length} in Ledger`
    : phase.kind === "during" ? `day ${phase.day} of ${trip.days}`
    : phase.kind === "after" ? "ended"
    : phase.days === 1 ? "starts tomorrow" : `starts in ${phase.days} days`;
  return (
    <button type="button" className="setrow triprow" onClick={onOpen}>
      <span className="m">
        <span className="tripname">{trip.name}</span>
        <small>{trip.days === 1 ? labelShort(trip.start) : tripDates(trip)}, {state}</small>
      </span>
      <span className="a">
        {concluded
          ? <><CheckIcon />{formatMinor(concludedTotal(posted), data.base)}</>
          : formatMinor(t.mine, data.base)}
        {!concluded && <small>{trip.budget !== undefined ? `spent of ${formatMinor(trip.budget, data.base)}` : "spent"}</small>}
      </span>
      <NextIcon />
    </button>
  );
}
