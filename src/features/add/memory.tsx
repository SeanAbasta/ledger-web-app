import { createContext, useContext, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import type { Draft } from "./draft";
import { noUnsaved, type Unsaved } from "./unsaved";

/** What Undo of Save put back: the values, a counter that remounts the forms, and whether a form has taken them. */
export type Refill = { draft: Draft; n: number; taken?: boolean };

interface Memory {
  /** What was typed on Add and not saved, kept while another screen is open. */
  unsaved: MutableRefObject<Unsaved>;
  /** Undo of a save: the values go back into the Add form (the message can outlive the Add tab). */
  refill?: Refill;
  putBack: (draft: Draft) => void;
  taken: () => void;
}

const C = createContext<Memory | null>(null);

export function useAddMemory(): Memory {
  const v = useContext(C);
  if (!v) throw new Error("useAddMemory outside provider");
  return v;
}

export function AddMemoryProvider({ children }: { children: ReactNode }) {
  const unsaved = useRef<Unsaved>(noUnsaved());
  const [refill, setRefill] = useState<Refill>();
  const fns = useMemo(() => ({
    putBack: (draft: Draft) => setRefill((r) => ({ draft, n: (r?.n ?? 0) + 1 })),
    taken: () => setRefill((r) => (r ? { ...r, taken: true } : r)),
  }), []);
  return <C.Provider value={{ unsaved, refill, ...fns }}>{children}</C.Provider>;
}
