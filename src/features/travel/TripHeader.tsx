import { formatMinor } from "../../data/money";
import type { Trip, TripItem } from "../../data/schema";
import { budgetLeft, dayRail, daysLeft, perDay, tripPhase } from "../../data/tripMath";

/** The big figure: what has been spent, with the centavos small. */
function Spent({ amount, base }: { amount: number; base: string }) {
  const text = formatMinor(amount, base);
  const at = text.lastIndexOf(".");
  return (
    <p className="triphero">
      <span className="v">{at < 0 ? text : text.slice(0, at)}{at >= 0 && <small>{text.slice(at)}</small>}</span>
      <em>spent</em>
    </p>
  );
}

/**
 * The top of a trip: spent first, then the budget bar and what is left, then what can be spent a day.
 * Over budget the bar is full and amber, never red. The day cells are a picture of "Day 3 of 5", shaded
 * like the calendar by what each day cost.
 */
export function TripTop({ trip, items, base, mine, today, showDays, showSay }: { trip: Trip; items: TripItem[]; base: string; mine: number; today: string; showDays: boolean; showSay: boolean }) {
  const fmt = (n: number) => formatMinor(n, base);
  const left = budgetLeft(trip, { mine });
  const open = trip.status === "open";
  const day = open ? perDay(trip, { mine }, today) : undefined;
  // The first part of the line is the one that matters, so it is the bold one.
  const [strong, rest] = left === undefined ? ["", ""]
    : left < 0 ? [`${fmt(-left)} over`, ` your ${fmt(trip.budget!)} budget`]
    : open ? [`${fmt(left)} left`, ` of ${fmt(trip.budget!)}`]
    : [`${fmt(left)} under`, ` your ${fmt(trip.budget!)} budget`];
  const used = trip.budget !== undefined ? (trip.budget > 0 ? Math.max(0, mine) / trip.budget : mine > 0 ? 1 : 0) : 0;
  const cells = open ? dayRail(trip, items, base, today) : [];
  return (
    <div className="triptop">
      <Spent amount={mine} base={base} />
      {left !== undefined && (
        <>
          <div className={used > 1 ? "tripbar over" : "tripbar"} role="meter" aria-label="Budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, used) * 100)} aria-valuetext={strong + rest}>
            <i style={{ width: `${Math.min(1, used) * 100}%` }} />
          </div>
          <p className="tripsay" aria-live="polite"><b>{strong}</b>{rest}</p>
        </>
      )}
      {showSay && day !== undefined && left! >= 0 && daysLeft(trip, today) > 0 && tripPhase(trip, today).kind !== "after" && <p className="tripsay">You can still spend {fmt(day)} a day.</p>}
      {showDays && (
        <div className="tripdays" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${Math.min(cells.length, 7)}, minmax(0, 1fr))` }}>
          {cells.map((c) => <span key={c.date} className={c.state === "today" ? "now" : c.level ? `l${c.level}` : undefined}>{Number(c.date.slice(8))}</span>)}
        </div>
      )}
    </div>
  );
}
