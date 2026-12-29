import { useNav } from "../../ui/nav";
import { Ledger } from "./Ledger";

/** Sub-screens: "day" (date), "trip" + id, "cat" + category, "search", "edit" + entry id, "plan" + plan id (with date). */
export function LedgerScreen() {
  const { screen, go, open } = useNav();
  const { sub, id } = screen;
  return (
    <Ledger initialDate={screen.date} initialView={sub === "day" ? "Day" : undefined} notice={screen.notice} tripFilter={sub === "trip" ? id : undefined}
      initialCat={sub === "cat" ? id : undefined} initialSearch={sub === "search"} initialOpen={sub === "edit" || sub === "plan" ? id : undefined}
      onOpenTrip={(trip) => go({ tab: "Travel", id: trip })} onAdd={() => open({ tab: "Add" })} />
  );
}
