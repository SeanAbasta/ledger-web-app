import { useEffect, useState } from "react";
import { dueFor } from "../../data/cards";
import { CURRENCIES } from "../../data/currencies";
import { labelShort } from "../../data/dates";
import { convertMinor, formatMinor, minorDigits, parseMinor } from "../../data/money";
import { nameOf } from "../../data/collections";
import { AccountOptions } from "../../ui/AccountOptions";
import { useNumberPad } from "../../ui/amountEntry";
import { useFitChips } from "../../ui/useFitChips";
import { categoryChips, visibleChips } from "../../ui/categoryChipList";
import { formatMoney, unformat } from "../../ui/moneyFormat";
import { NumberPad } from "../../ui/NumberPad";
import { SplitRepeat } from "./SplitRepeat";
import { AmountArea, closeKeyboard, openSelect, PickDate, dateWord, PickSelect, SaveButton, useTyping } from "./parts";
import { splitShape } from "./splitPreview";
import { touchScreen, useExpenseForm, type ExpenseFormProps } from "./useExpenseForm";

export const dayWord = dateWord;

/** A rate the save accepts. */
const RATE = /^\d+(\.\d+)?$/;

/** The Add tab's new expense: the amount first, on the app's number keys, then the name and the rest. */
export function AddExpense(props: ExpenseFormProps) {
  // After a save the screen is back to its start: number keys up, typing into the amount.
  const f = useExpenseForm({ ...props, onDone: (s) => { setPanel(undefined); setTarget("amount"); setAllCats(false); props.onDone?.(s); } });
  const { settings, amount, setAmount, rate, setRate, category, setCategory, note, setNote, date, setDate, accountId, setAccountId, accounts, kind, split } = f;
  const pad = useNumberPad();
  const { typing, focusProps } = useTyping();
  const [target, setTarget] = useState<"amount" | "rate">("amount");
  const [panel, setPanel] = useState<"Split" | "Repeat">();
  const [allCats, setAllCats] = useState(false);

  // A trip's expense (Travel): no "Again", nothing repeats, and the rate is already the trip's.
  const trip = props.trip?.trip;
  const currency = f.currency || settings.defaultCurrency;
  const base = settings.baseCurrency;
  const foreign = !!f.currency && f.foreign;
  const decimals = minorDigits(currency);
  const minor = parseMinor(amount, currency);
  const rateOk = RATE.test(rate);
  const toRate = foreign && target === "rate" && !panel;

  // As the text box does: a currency with fewer decimals trims what was typed.
  useEffect(() => {
    const clean = unformat(formatMoney(amount, { decimals }));
    if (clean !== amount) setAmount(clean);
  }, [amount, decimals]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!foreign) setTarget("amount"); }, [foreign]);

  const needsPick = f.needsAccount && !accountId;
  const needsRate = foreign && !rateOk;
  const askRate = () => { closeKeyboard(); setPanel(undefined); setTarget("rate"); };
  const fix = !minor ? undefined
    : needsPick ? { label: "Pick an account to save", go: () => openSelect("ap-account") }
    : needsRate ? { label: "Add the rate to save", go: askRate }
    : undefined;
  const submit = () => { if (minor && !fix) void f.save(); };

  const again = note ? [] : f.again;
  const cats = categoryChips(settings.categories, category);
  const short = visibleChips(settings.categories, category);
  const catRow = useFitChips(short.more, allCats);
  const shownCats = allCats ? cats : short.shown;

  const words = splitWords();
  const repeats = kind === "recurring" ? { weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" }[f.freq] : kind === "installment" ? `${f.count || 0} payments` : "";
  const set = [words, repeats && (words ? repeats.toLowerCase() : repeats)].filter(Boolean).join(", ");

  /** What the split comes to, in a few words, for the line that opened it. */
  function splitWords(): string {
    if (!split) return "";
    const names = f.picks.map(([, n]) => n);
    if (!names.length) return "";
    const shape = splitShape({ names: f.names, paidBy: f.paidBy, mode: f.mode, custom: f.custom, kept: f.kept }, amount, currency, f.people, kind, f.count);
    const plain = `Split with ${names.length > 1 ? `${names.length} people` : names[0]}`;
    if (!shape || "error" in shape) return plain;
    const { shares, paidBy } = shape.split;
    if (paidBy !== "me") {
      const mine = shares.find((s) => s.personId === "me");
      return mine ? `You owe ${shape.name(paidBy)} ${formatMinor(mine.amount, currency)}` : plain;
    }
    if (!shares.length) return plain;
    const total = formatMinor(shares.reduce((a, s) => a + s.amount, 0), currency);
    return shares.length === 1 ? `${shape.name(shares[0]!.personId)} owes ${total}` : `${shares.length} people owe ${total}`;
  }

  const openPanel = () => { closeKeyboard(); setTarget("amount"); setPanel(!trip && kind !== "one-off" && !split ? "Repeat" : "Split"); };
  const toAmount = () => { setTarget("amount"); setPanel(undefined); };

  return (
    <form className={`addpad${amount ? "" : " blank"}${typing && pad && touchScreen() ? " typing" : ""}${panel ? " paneled" : ""}`} {...focusProps}
      onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <AmountArea pad={pad} value={amount} onChange={setAmount} currency={currency}
        currencies={[...new Set([settings.defaultCurrency, ...CURRENCIES, currency].filter(Boolean))]} onCurrency={f.setCurrency}
        cursor={!typing && !panel && !toRate} onTap={toAmount}>
        {foreign && (
          <div className="ap-rate">
            {toRate ? (
              <>
                <span>{base === "PHP" ? "Pesos" : base} for 1 {currency}</span>
                {pad
                  ? <output className="ap-ratefig" aria-label={`Rate ${rate || "empty"}`}>{rate}<i className="ap-cursor" aria-hidden="true" /></output>
                  : <input className="ap-ratefig" aria-label={`Rate, ${base} per 1 ${currency}`} inputMode="decimal" autoFocus value={rate} onChange={(e) => setRate(e.target.value)} />}
              </>
            ) : rateOk ? (
              <>
                <span className="ap-conv">{trip && "≈ "}{formatMinor(convertMinor(minor ?? 0, rate, currency, base), base)} at {rate}</span>
                <button type="button" className="ap-link" onClick={askRate}>Change rate</button>
              </>
            ) : (
              <button type="button" className="ap-link" onClick={askRate}>Add the {base === "PHP" ? "peso" : base} rate</button>
            )}
          </div>
        )}
      </AmountArea>

      <input className={`ap-name${note ? " typed" : ""}`} aria-label="Name" value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was it?" enterKeyHint="done" autoComplete="off"
        onKeyDown={(e) => { if (e.key === "Enter" && touchScreen()) { e.preventDefault(); e.currentTarget.blur(); } }} />

      {/* The row keeps its space once a name is typed, so nothing moves. */}
      {!panel && !trip && (
        <div className="ap-again" role="group" aria-label="Again">
          {again.length > 0 && <span aria-hidden="true">Again</span>}
          {again.map((a) => {
            const w = f.againWords(a);
            return <button key={a.note} type="button" className="ap-link" aria-label={`${a.note}${w ? `, ${w}` : ""}. Fills the name, category and split.`} onClick={() => f.pickAgain(a)}>{a.note}</button>;
          })}
        </div>
      )}

      <div ref={catRow} className={allCats ? "ap-cats all" : "ap-cats"}>
        <div className="ap-catlist" role="radiogroup" aria-label="Category">
          {shownCats.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={c === category} className={c === category ? "ap-cat on" : "ap-cat"} onClick={() => { setCategory(c); setAllCats(false); }}>{c}</button>
          ))}
        </div>
        {!allCats && <button type="button" className="ap-cat more" hidden={short.more === 0} aria-expanded={false} aria-label={`More categories, ${short.more} more`} onClick={() => setAllCats(true)}>More</button>}
      </div>

      <div className="ap-second">
        {accounts.length > 0 && (f.someoneElsePaid
          ? <span className="ap-none">No account</span>
          : <PickSelect id="ap-account" label="Account" className={needsPick && minor ? "missing" : undefined} value={accountId} onChange={setAccountId} shown={accountId ? `${nameOf(accountId, accounts, "Removed account")}${trip && accountId === trip.accountId ? ", trip card" : ""}` : "Pick an account"}>
              {!accountId && <option value="" disabled>Pick an account</option>}
              <AccountOptions accounts={accounts} />
            </PickSelect>)}
        <PickDate label={kind === "one-off" ? "Date" : "Starts"} value={date} onChange={setDate} shown={dayWord(date)} />
        {!panel && <button type="button" className="ap-link end" onClick={openPanel}>{set || (trip ? "Split" : "Split or repeat")}</button>}
      </div>

      {f.billable && f.card && f.nextCut && (
        <div className="ap-row">
          <span>Bill on next statement<small>{labelShort(f.nextCut)} statement, due {labelShort(dueFor(f.card, f.nextCut))}</small></span>
          <button type="button" className={`toggle ${f.nextBill ? "on" : ""}`} aria-pressed={f.nextBill} aria-label="Bill on next statement" onClick={() => f.setNextBill(!f.nextBill)}><i /></button>
        </div>
      )}

      {panel ? (
        <SplitRepeat splitOnly={!!trip} f={f} tab={panel} onTab={setPanel} onDone={() => setPanel(undefined)} currency={currency} />
      ) : pad && (
        <NumberPad value={toRate ? rate : amount} onChange={toRate ? setRate : setAmount} decimals={toRate ? 8 : decimals} maxDigits={toRate ? 6 : undefined} onEnter={submit} />
      )}

      <SaveButton ready={!!minor} fix={fix} error={f.error} />
    </form>
  );
}
