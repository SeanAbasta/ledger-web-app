import { useLedger } from "../../ui/Ledger";
import { useNav } from "../../ui/nav";
import { ScreenHeader } from "../../ui/ScreenHeader";
import { useShell } from "../../ui/shell";
import { useEffect, useState } from "react";
import { listAll } from "../../data/collections";
import { PAGES, Settings } from "./Settings";

/** Settings has its own way out (Back), and no tabs or gear (see settings.css). */
export function SettingsScreen() {
  const { screen, back, open, canBack } = useNav();
  const { openSetup } = useShell();
  const { store, rev } = useLedger();
  // The header names the account, card or person whose page is open.
  const [name, setName] = useState<string>();
  useEffect(() => {
    let stale = false;
    const kind = screen.sub === "people" ? "people" : "accounts";
    if (screen.id) void listAll(store, kind).then((all) => { if (!stale) setName(all.find((x) => x.id === screen.id && !x.deleted)?.name); });
    else setName(undefined);
    return () => { stale = true; };
  }, [store, rev, screen.sub, screen.id]);
  const wide = typeof matchMedia === "function" && matchMedia("(min-width: 900px)").matches;
  const page = PAGES.find(([p]) => p === screen.sub)?.[1];
  const title = wide ? "Settings" : (screen.id && name) || page || "Settings";
  return (
    <>
      <ScreenHeader title={title} onBack={() => (canBack ? back() : open({ tab: screen.sub ? "Settings" : "Add" }))} />
      <section className="body"><Settings onSetup={openSetup} /></section>
    </>
  );
}
