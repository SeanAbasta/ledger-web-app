import { formatMinor } from "../data/money";

/** An amount as shown on screen: a minus is the long minus sign. For display only, never for a field or a file. */
export const shownMoney = (minor: number, currency: string): string => formatMinor(minor, currency).replace(/^-/, "\u2212");
