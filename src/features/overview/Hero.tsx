import { moneyParts } from "../../data/money";

/** The big figure with its word: "₱53,399.67 spent", "₱110,076.00 left". The text reads the same as formatMinor. */
export function Hero({ minor, currency, word }: { minor: number; currency: string; word: string }) {
  const p = moneyParts(minor, currency);
  const long = `${p.symbol}${p.whole}${p.cents}${word}`.length > 17;
  return (
    <div className={long ? "ov-hero long" : "ov-hero"}>
      <span className="v">{p.sign}{p.symbol}{p.whole}{p.cents && <small>{p.cents}</small>}</span>{" "}
      <em>{word}</em>
    </div>
  );
}
