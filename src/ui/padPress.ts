import { formatMoney, unformat } from "./moneyFormat";

export type PadKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "." | "del";

/** Most digits before the point: room for any real amount, and far inside exact integer math. */
export const MAX_DIGITS = 10;

/** The plain amount after one key. The same rules as the text box (moneyFormat.ts): decimals per currency, one point. */
export function padPress(value: string, key: PadKey, decimals: number, maxDigits = MAX_DIGITS): string {
  if (key === "del") return value.slice(0, -1);
  if (key === "." && (decimals === 0 || value.includes("."))) return value;
  const next = unformat(formatMoney(value + key, { decimals }));
  return next.split(".")[0]!.length > maxDigits ? value : next;
}
