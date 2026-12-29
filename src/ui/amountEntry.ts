import { useEffect, useState } from "react";

/**
 * How amounts are typed on the Add tab. "pad" is V3's own number keys on phones; set it to
 * "phone-keyboard" to go back to the iPhone's keyboard (ui/MoneyInput.tsx). Computers always get a text box.
 */
export const AMOUNT_ENTRY: "pad" | "phone-keyboard" = "pad";

const COMPUTER = "(min-width: 701px) and (hover: hover) and (pointer: fine)";

/** True when the amount is typed on the app's own number keys. */
export function useNumberPad(): boolean {
  const computer = () => typeof matchMedia === "function" && matchMedia(COMPUTER).matches;
  const [is, setIs] = useState(computer);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const m = matchMedia(COMPUTER);
    const on = () => setIs(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return AMOUNT_ENTRY === "pad" && !is;
}
