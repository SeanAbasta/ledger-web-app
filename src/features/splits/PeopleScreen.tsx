import { useNav } from "../../ui/nav";
import { Splits } from "./Splits";

export function PeopleScreen() {
  const { screen } = useNav();
  return <Splits initialPerson={screen.id} />;
}
