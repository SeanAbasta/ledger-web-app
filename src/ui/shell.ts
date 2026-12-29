import { createContext, useContext } from "react";

/** What any screen can ask of the shell. */
export interface Shell {
  /** The gear's dot: something needs attention. */
  attention: boolean;
  openSync: () => void;
  openSetup: () => void;
}

export const ShellContext = createContext<Shell>({ attention: false, openSync: () => {}, openSetup: () => {} });
export const useShell = () => useContext(ShellContext);
