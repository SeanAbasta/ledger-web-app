import { createContext, useContext, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import type { LeaveGuard } from "./leaveGuard";

export type Tab = "Add" | "Ledger" | "Overview" | "People" | "Travel" | "Settings";
/** The tab bar (phones) and top bar (computers). Settings sits behind the gear in each header. */
export const TABS: Exclude<Tab, "Settings">[] = ["Add", "Ledger", "Overview", "People", "Travel"];

/**
 * The one description of where the app is. `sub` is the sub-screen within a tab and `id` what it is about:
 *   Add       sub "Income" | "Transfer" | "Trip" (else Expense, or the kind last typed in)
 *   Ledger    date; sub "day" opens the Day view; sub "trip" + id lists what one trip posted; notice
 *   Overview  sub "coming" (Coming up); sub "card" + id (scroll to that card)
 *   People    id: a person
 *   Travel    id: a trip
 *   Settings  sub: the page; id: a card to scroll to
 */
export interface Screen {
  tab: Tab;
  sub?: string;
  id?: string;
  date?: string;
  notice?: string;
  /** Travel, sub "item": the trip expense being edited. */
  item?: string;
}

export interface Nav {
  screen: Screen;
  /** Changes on every move, so a screen starts fresh from its description. */
  key: number;
  /** Go somewhere from here: Back comes back. With `replace`, this screen is swapped out instead. */
  go: (s: Screen, opts?: { replace?: boolean }) => void;
  /** A tab (or a jump with nothing to go back to). */
  open: (s: Screen) => void;
  back: () => void;
  canBack: boolean;
  /** Remember something about the screen on show (the picked period, the kind of entry) without restarting it. */
  update: (patch: Partial<Screen>) => void;
}

const C = createContext<Nav | null>(null);

export function useNav(): Nav {
  const v = useContext(C);
  if (!v) throw new Error("useNav outside provider");
  return v;
}

interface Entry { screen: Screen; key: number }

/** Keeps where the app is and how it got there. A screen with typed changes can hold a move (leaveGuard.ts). */
export function NavProvider({ guard, children }: { guard: MutableRefObject<LeaveGuard | undefined>; children: ReactNode }) {
  const [stack, setStack] = useState<Entry[]>([{ screen: { tab: "Add" }, key: 0 }]);
  const n = useRef(0);
  const fns = useMemo(() => {
    const move = (next: (s: Entry[]) => Entry[]) => {
      const run = () => setStack(next);
      if (!guard.current?.(run)) run();
    };
    const entry = (screen: Screen): Entry => ({ screen, key: ++n.current });
    return {
      go: (s: Screen, opts?: { replace?: boolean }) => { const e = entry(s); move((st) => [...(opts?.replace ? st.slice(0, -1) : st), e].slice(-30)); },
      open: (s: Screen) => { const e = entry(s); move(() => [e]); },
      back: () => { const key = ++n.current; move((st) => (st.length > 1 ? [...st.slice(0, -2), { screen: st[st.length - 2]!.screen, key }] : st)); },
      update: (patch: Partial<Screen>) => setStack((st) => { const top = st[st.length - 1]!; return [...st.slice(0, -1), { key: top.key, screen: { ...top.screen, ...patch } }]; }),
    };
  }, [guard]);
  const top = stack[stack.length - 1]!;
  return <C.Provider value={{ ...fns, screen: top.screen, key: top.key, canBack: stack.length > 1 }}>{children}</C.Provider>;
}
