import { useEffect, useRef, useState, type ReactElement } from "react";
import { AddScreen } from "./features/add/AddScreen";
import { AddMemoryProvider } from "./features/add/memory";
import { LedgerScreen } from "./features/ledger/LedgerScreen";
import { OverviewScreen } from "./features/overview/OverviewScreen";
import { healthOf } from "./features/settings/health";
import { SettingsScreen } from "./features/settings/SettingsScreen";
import { PeopleScreen } from "./features/splits/PeopleScreen";
import { Gate } from "./features/sync/Gate";
import { SetupSheet } from "./features/sync/SetupSheet";
import { SyncSheet } from "./features/sync/SyncSheet";
import { TravelScreen } from "./features/travel/TravelScreen";
import { daysLeft } from "./sync/config";
import { AddIcon, LedgerIcon, OverviewIcon, PeopleIcon, TravelIcon } from "./ui/icons";
import { LeaveGuardRef, type LeaveGuard } from "./ui/leaveGuard";
import { LedgerProvider, useLedger } from "./ui/Ledger";
import { NavProvider, TABS, useNav, type Tab } from "./ui/nav";
import { Gear } from "./ui/ScreenHeader";
import { ShellContext } from "./ui/shell";
import { useShortcuts } from "./ui/shortcuts";
import { SyncProvider, useSync } from "./ui/Sync";
import { ToastProvider } from "./ui/Toast";

/** One icon per tab: the phone tab bar and the computer's top bar. */
const ICON: Record<Exclude<Tab, "Settings">, () => ReactElement> = { Add: AddIcon, Ledger: LedgerIcon, Overview: OverviewIcon, People: PeopleIcon, Travel: TravelIcon };

const SCREEN: Record<Tab, () => ReactElement> = { Add: AddScreen, Ledger: LedgerScreen, Overview: OverviewScreen, People: PeopleScreen, Travel: TravelScreen, Settings: SettingsScreen };

/** Lists read better in a narrower column on big screens; Overview uses the full one. */
const READING_TABS: Tab[] = ["Add", "Ledger", "Travel", "People", "Settings"];

function Shell() {
  const { screen, key, open } = useNav();
  const [sheet, setSheet] = useState<"sync" | "setup">();
  const { status, config } = useSync();
  const { store, rev } = useLedger();
  // The gear's dot: the token is expired or expires within 30 days, or nothing is backed up (Data health).
  const [stamps, setStamps] = useState<{ synced?: string; exported?: string }>({});
  useEffect(() => {
    let stale = false;
    void Promise.all([store.getMeta<string>("lastSynced"), store.getMeta<string>("lastExported")]).then(([synced, exported]) => { if (!stale) setStamps({ synced, exported }); });
    return () => { stale = true; };
  }, [store, rev, status.lastSynced]);
  const attention = healthOf({ connected: !!config, syncState: status.state, tokenError: status.reason === "token", lastSynced: status.lastSynced ?? stamps.synced, lastExported: stamps.exported, tokenDays: daysLeft(config), now: new Date() }).attention;
  // Computer shortcuts (Off switch in Settings): N opens Add, / searches the Ledger, [ and ] step the period.
  useShortcuts((s, e) => {
    if (s === "new") open({ tab: "Add" });
    else if (s === "search" && screen.tab === "Ledger") { e.preventDefault(); document.querySelector<HTMLInputElement>(".body .search")?.focus(); }
    else if (s === "prev" || s === "next") document.querySelector<HTMLButtonElement>(`.body .nav button[aria-label^="${s === "prev" ? "Previous" : "Next"}"]`)?.click();
  });
  // A new screen starts at its top.
  useEffect(() => { window.scrollTo(0, 0); }, [key]);

  const Screen = SCREEN[screen.tab];
  return (
    <ShellContext.Provider value={{ attention, openSync: () => setSheet("sync"), openSetup: () => setSheet("setup") }}>
      <div className={screen.tab === "Add" ? "win on-add" : "win"}>
        <a className="skiplink" href="#room" onClick={(e) => { e.preventDefault(); document.getElementById("room")?.focus(); }}>Skip to this room</a>
        <nav className="side" aria-label="Rooms">
          <div className="brand">Ledger</div>
          {TABS.map((n) => {
            const Icon = ICON[n];
            return (
              <button key={n} className={n === screen.tab ? "on" : ""} aria-current={n === screen.tab ? "page" : undefined} onClick={() => open({ tab: n })}>
                <Icon /><span>{n}</span>
              </button>
            );
          })}
          <span className="topacts"><Gear /></span>
        </nav>
        <main id="room" tabIndex={-1} className={READING_TABS.includes(screen.tab) ? "reading" : undefined} data-tab={screen.tab}>
          <Screen key={key} />
        </main>
        <Gate />
        {sheet === "sync" && <SyncSheet onClose={() => setSheet(undefined)} onSetup={() => setSheet("setup")} />}
        {sheet === "setup" && <SetupSheet onClose={() => setSheet(undefined)} />}
      </div>
    </ShellContext.Provider>
  );
}

export function App() {
  // A screen holding typed changes (the Ledger's side pane) can ask before a move drops them.
  const guard = useRef<LeaveGuard | undefined>(undefined);
  return (
    <LedgerProvider>
      <SyncProvider>
        <ToastProvider>
          <LeaveGuardRef.Provider value={guard}>
            <NavProvider guard={guard}>
              <AddMemoryProvider>
                <Shell />
              </AddMemoryProvider>
            </NavProvider>
          </LeaveGuardRef.Provider>
        </ToastProvider>
      </SyncProvider>
    </LedgerProvider>
  );
}
