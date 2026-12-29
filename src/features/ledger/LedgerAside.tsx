import { useNav } from "../../ui/nav";
import { useWide } from "../../ui/useWide";
import { Ledger } from "./Ledger";

/** The list beside Add on computers (drawing desk-add): the three totals and the month. */
export function LedgerAside() {
  const { open } = useNav();
  return useWide() ? <Ledger aside onAdd={() => open({ tab: "Add" })} /> : null;
}
