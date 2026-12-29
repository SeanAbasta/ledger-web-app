import { useEffect, useRef, useState } from "react";
import { getSettings, list, listAll, remove as removeItem, upsert } from "../../data/collections";
import { canBillNext, cutoffFor, nextCutoff } from "../../data/cards";
import { startAccount, startCategory } from "../../data/defaults";
import { addEntry, deleteEntry, loadEntries, restoreEntry, updateEntry } from "../../data/months";
import { defaultTripDate, itemAsEntry } from "../../data/tripMath";
import { addTripItem, deleteTripItem, restoreTripItems, updateTrip, updateTripItem } from "../../data/tripOps";
import { formatMinor, parseMinor, splitEvenly } from "../../data/money";
import { addDays, labelShort, today } from "../../data/dates";
import type { Account, Entry, Frequency, Person, Settings, SplitMode, Trip, TripItem } from "../../data/schema";
import { isCard, monthOf, DEFAULT_SETTINGS } from "../../data/schema";
import { addName, namesOf, payerAfter, resolveNames, splitFormOf, splitFromForm, toggleName, type SplitFormState } from "../../data/splitForm";
import { MODE_LABEL } from "../../ui/splitLabels";
import { afterSave, opensLedger, savedLine } from "./afterSave";
import { modeAfterPayer, splitPreview } from "./splitPreview";
import { useLedger } from "../../ui/Ledger";
import { UNDO_FAILED, useToast } from "../../ui/Toast";
import { myShare } from "../../data/splits";
import { MAX_PAYMENTS } from "../../data/planEdit";
import type { Draft, ExpenseDraft } from "./draft";
import { isBlank } from "./unsaved";
import { recents, type Again } from "./recents";
import { nextTripRate, switchRate } from "./rateForCurrency";
import { loadLastUsed, rememberUsed } from "../../ui/lastUsed";

/** A phone or tablet: its Return key closes the keyboard. */
export const touchScreen = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

export type Kind = "one-off" | "recurring" | "installment";
export const KINDS = ["one-off", "recurring", "installment"] as const;
export const FREQ = ["weekly", "monthly", "yearly"] as const;

/**
 * What was just added: a short line to show, and the date to open the Ledger at. `open` is set when the
 * Add tab should go straight to the Ledger (a plan that starts later); otherwise it stays on Add.
 */
export interface SavedNote {
  message: string;
  date: string;
  open?: boolean;
  /** The Undo toast: its first line (else `message`), a second line (my share and who owes), and the way back. */
  toast?: string;
  sub?: string;
  undo?: () => Promise<void>;
  /** The form's values when saved, for Undo to put back. */
  draft?: Draft;
}

export interface ExpenseFormProps {
  entry?: Entry;
  onDone?: (saved?: SavedNote) => void;
  draft?: ExpenseDraft;
  onDraft?: (d?: ExpenseDraft) => void;
  trip?: { trip: Trip; item?: TripItem };
}

/**
 * Everything the expense form knows and does: its fields, what Save writes, Again names and split picking.
 * Two views use it: the Add tab's screen (AddExpense.tsx) and the edit and trip sheets (AddForm.tsx).
 */
export function useExpenseForm({ entry: entryProp, onDone, draft, onDraft, trip }: ExpenseFormProps) {
  const { store, rev, changed } = useLedger();
  const { show } = useToast();
  const entry = entryProp ?? (trip?.item ? itemAsEntry(trip.item) : undefined);
  const d = entry ? undefined : draft;
  // Again chips (new expenses only): the most repeated notes of the last 30 days.
  const [again, setAgain] = useState<Again[]>([]);
  // Where the category came from when an Again chip filled it ("from Coffee").
  const [catSource, setCatSource] = useState<{ name: string; from: string }>();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [people, setPeople] = useState<Person[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [amount, setAmount] = useState(entry ? formatMinor(entry.amount, entry.currency).replace(/[^\d.]/g, "") : d?.amount ?? "");
  const [currency, setCurrency] = useState(entry?.currency ?? d?.currency ?? trip?.trip.currency ?? "");
  const [rate, setRate] = useState(entry?.rate ?? d?.rate ?? "");
  const [category, setCategory] = useState(entry?.category ?? d?.category ?? "");
  const [note, setNote] = useState(entry?.note ?? d?.note ?? "");
  const [date, setDate] = useState(entry?.date ?? d?.date ?? (trip ? defaultTripDate(trip.trip, today()) : today()));
  const [accountId, setAccountId] = useState(entry?.accountId ?? d?.accountId ?? "");
  // The account and category a new item started with, so the form can say they came from a default.
  const [startAcct, setStartAcct] = useState({ id: "", from: "" });
  const [startCat, setStartCat] = useState({ name: "", from: "" });
  const [kind, setKind] = useState<Kind>(d?.type ?? "one-off");
  const [freq, setFreq] = useState<Frequency>(d?.freq ?? "monthly");
  const [count, setCount] = useState(d?.count ?? "12");
  const [end, setEnd] = useState(d?.end ?? "");

  const [nextBill, setNextBill] = useState(!!entry?.nextBill || !!d?.nextBill);
  const [split, setSplit] = useState(!!entry?.split || !!d?.split);
  const [paidBy, setPaidBy] = useState(entry?.split?.paidBy ?? d?.paidBy ?? "me");
  const [mode, setMode] = useState<SplitMode>(entry?.split?.mode ?? d?.mode ?? "half");
  const [names, setNames] = useState(d?.names ?? "");
  const [newName, setNewName] = useState(d?.newName ?? "");
  const [custom, setCustom] = useState<Record<string, string>>(d?.custom ?? {});
  // People in this split who were removed in Settings since. They stay in it unless the split is changed.
  const [kept, setKept] = useState<SplitFormState["kept"]>(d?.kept ?? []);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const s = await getSettings(store);
      const [p, a] = await Promise.all([list(store, "people"), list(store, "accounts")]);
      setSettings(s);
      setPeople(p);
      setAccounts(a);
      setCurrency((c) => c || s.defaultCurrency);
      const last = loadLastUsed();
      const cat = startCategory(s.defaults, last, s.categories);
      if (!entry) setStartCat({ name: cat, from: s.defaults?.lastUsed && last.category === cat ? "last used" : s.defaults?.category === cat ? "default" : "" });
      setCategory((c) => c || (entry ? s.categories[0] ?? "" : cat));
      if (!entry) {
        const tripAcct = trip?.trip.accountId && a.some((x) => x.id === trip.trip.accountId) ? trip.trip.accountId : "";
        const start = tripAcct || startAccount("expense", s.defaults, last, a);
        setStartAcct({ id: start, from: tripAcct ? "trip card" : s.defaults?.lastUsed && last.expense === start ? "last used" : "default" });
        setAccountId((x) => x || start);
      }
      if (entry?.split) {
        const f = splitFormOf(entry.split, entry.currency, p, await listAll(store, "people"));
        setNames(f.names);
        setPaidBy(f.paidBy);
        setCustom(f.custom);
        setKept(f.kept);
      }
    })();
  }, [store, entry]);

  // A trip knows its rates: a foreign currency starts on the trip's rate for it (or the item's own, kept as typed).
  useEffect(() => {
    if (!trip || currency === settings.baseCurrency || !currency) return;
    setRate((r) => r || trip.trip.rates[currency] || "");
  }, [trip, currency, settings.baseCurrency]);

  useEffect(() => {
    if (entry || trip) return;
    let stale = false;
    const t = today();
    void loadEntries(store, addDays(t, -30), t).then((es) => { if (!stale) setAgain(recents(es, t)); });
    return () => { stale = true; };
  }, [store, rev, entry]);

  // What is typed, for Undo and for the Add tab to keep while another room is open.
  const snapshot = (): ExpenseDraft => ({ amount, note, date, accountId, category, type: kind, freq, count, end, nextBill, split, names, newName, mode, paidBy, custom, kept, currency, rate });
  const reported = useRef("");
  useEffect(() => {
    if (entry || !onDraft) return;
    const fields = snapshot();
    const json = isBlank(fields) ? "" : JSON.stringify(fields);
    if (json === reported.current) return;
    reported.current = json;
    onDraft(json ? fields : undefined);
  });
  const foreign = currency !== settings.baseCurrency;
  const nameList = namesOf(names);
  // When someone else paid a split, none of my money moved, so no account is needed.
  const someoneElsePaid = split && paidBy !== "me";
  const needsAccount = accounts.length > 0 && !someoneElsePaid;
  // "Bill on next statement": one-off card expenses I paid, dated on the cut-off day or up to 2 days before
  // (or already moved, so it can be turned off).
  const card = accounts.find((a) => a.id === accountId && isCard(a));
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const billable = !trip && !!card && validDate && entry?.kind !== "income" && (!!entry || kind === "one-off") && !someoneElsePaid && (canBillNext(card, date) || !!entry?.nextBill);
  const nextCut = card && validDate ? nextCutoff(card, cutoffFor(card, date)) : undefined;

  // Rates put aside per currency while this one item is being filled.
  const keptRates = useRef<Record<string, string>>({});
  const pickCurrency = (to: string) => {
    setRate(switchRate(keptRates.current, currency, rate, to, { base: settings.baseCurrency, trip: trip?.trip.rates, accounts }));
    setCurrency(to);
  };

  // A second Save while the first is still being written would add the entry twice.
  const saving = useRef(false);
  async function save() {
    if (saving.current) return;
    saving.current = true;
    setError("");
    try {
      const minor = parseMinor(amount, currency);
      if (!minor) return setError("Enter a valid amount");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Pick a date");
      if (needsAccount && !accountId) return setError("Pick an account");
      if (foreign && !/^\d+(\.\d+)?$/.test(rate)) return setError(`Enter the ${currency} to ${settings.baseCurrency} rate`);
      const n = kind === "installment" ? Number(count) : 0;
      if (kind === "installment" && (!Number.isInteger(n) || n < 2)) return setError("Payments must be 2 or more");
      if (kind === "installment" && n > MAX_PAYMENTS) return setError(`Payments can be ${MAX_PAYMENTS} at most`);
      const perPayment = kind === "installment" ? splitEvenly(minor, n)[0]! : minor;

      let splitVal;
      if (split) {
        const named = await resolveNames(store, nameList, people);
        // New people are saved now; keep them in the list so another Save after an error does not add them twice.
        setPeople((ps) => [...ps, ...named.filter((p) => !ps.some((x) => x.id === p.id))]);
        // An unchanged split is saved exactly as stored; removed people in it are never dropped.
        const original = entry?.split ? { amount: entry.amount, split: entry.split } : undefined;
        splitVal = splitFromForm({ names, paidBy, mode, custom, kept }, named, perPayment, currency, original);
      }

      if (trip) {
        // A trip expense: kept in the trip until Conclude. The rate is stored only when it differs from the
        // trip's, so changing the trip's rate later still revises every estimate that used it.
        const tripRate = trip.trip.rates[currency];
        const own = foreign && rate !== tripRate ? rate : undefined;
        const tripBase = {
          tripId: trip.trip.id, amount: minor, currency, category, note: note || undefined, date,
          accountId: someoneElsePaid ? undefined : accountId || undefined, split: splitVal, rate: own,
        };
        let takeBackItem: (() => Promise<void>) | undefined;
        if (entry) {
          const { tripId: _t, ...patch } = tripBase;
          await updateTripItem(store, entry.id, patch);
        } else {
          const made = await addTripItem(store, tripBase);
          takeBackItem = async () => { await deleteTripItem(store, made.id); };
        }
        if (foreign && !tripRate) await updateTrip(store, trip.trip.id, { rates: { ...trip.trip.rates, [currency]: rate } });
        changed();
        keptRates.current = {};
        if (entry) return onDone?.();
        const t = today();
        const r = afterSave({ form: "expense", amount, note, date, accountId, category, type: "one-off", freq, count, end, nextBill: false, split, names, newName, mode, paidBy, custom, kept }, t);
        setAmount(r.amount); setNote(r.note); setDate(defaultTripDate(trip.trip, t));
        setRate(nextTripRate(currency, settings.baseCurrency, trip.trip.rates, rate));
        setSplit(r.split); setNames(r.names); setNewName(r.newName); setMode(r.mode); setPaidBy(r.paidBy); setCustom(r.custom); setKept(r.kept);
        const owes = preview && !("error" in preview) ? preview.lines : [];
        return onDone?.({ date, message: savedLine({ note, category, amount: minor, currency, date, today: t }), toast: savedLine({ note, category, amount: minor, currency, date, today: t }), sub: splitVal ? [`yours ${formatMinor(myShare(minor, splitVal), currency)}`, ...owes].join(", ") : undefined, undo: takeBackItem });
      }

      const base = {
        kind: entry?.kind === "income" ? ("income" as const) : ("expense" as const), // never turn an income entry into an expense
        amount: perPayment,
        currency,
        category,
        note: note || undefined,
        // Someone else paid: none of my money moved, so no account is saved (an edit clears an old one).
        accountId: someoneElsePaid ? undefined : accountId || undefined,
        split: splitVal,
        rate: foreign ? rate : undefined,
        nextBill: billable && nextBill ? (true as const) : undefined, // undefined clears it on an edit
      };

      // What Undo of Save takes back out: the new entry, or the new plan.
      let takeBack: (() => Promise<void>) | undefined;
      if (entry) {
        await updateEntry(store, monthOf(entry.date), entry.id, { ...base, date });
      } else if (kind === "one-off") {
        const made = await addEntry(store, { ...base, date });
        takeBack = () => deleteEntry(store, monthOf(made.date), made.id);
      } else {
        const { rate: _r, ...ruleBase } = base;
        const made = await upsert(store, "rules", {
          ...ruleBase,
          type: kind,
          frequency: freq,
          start: date,
          end: kind === "recurring" && end ? end : undefined,
          count: kind === "installment" ? n : undefined,
          total: kind === "installment" ? minor : undefined,
        });
        takeBack = () => removeItem(store, "rules", made.id);
      }
      changed();
      keptRates.current = {};
      if (entry) return onDone?.();
      // The toast's second line: my share and who owes whom, the same words as the preview.
      const owes = preview && !("error" in preview) ? preview.lines : [];
      const sub = splitVal ? [`yours ${formatMinor(myShare(perPayment, splitVal), currency)}`, ...owes].join(", ") : undefined;
      const draftNow = snapshot();
      rememberUsed({ expense: someoneElsePaid ? undefined : accountId, category });
      // Stay on Add for the next one: clear what belongs to this item, keep account and category.
      const t = today();
      const r = afterSave({ form: "expense", amount, note, date, accountId, category, type: kind, freq, count, end, nextBill, split, names, newName, mode, paidBy, custom, kept }, t);
      setAmount(r.amount); setNote(r.note); setDate(r.date);
      setKind(r.type); setFreq(r.freq); setCount(r.count); setEnd(r.end); setNextBill(r.nextBill);
      setSplit(r.split); setNames(r.names); setNewName(r.newName); setMode(r.mode); setPaidBy(r.paidBy); setCustom(r.custom); setKept(r.kept);
      // A plan that starts later is easy to lose, so it still opens the Ledger at its first payment.
      const line = savedLine({ note, category, amount: minor, currency, date, today: t });
      const undoable = { toast: line, sub, undo: takeBack, draft: { kind: "Expense" as const, fields: draftNow } };
      onDone?.(opensLedger(kind, date, t)
        ? { date, open: true, message: `Saved. First payment ${labelShort(date)}${kind === "installment" ? `, ${n} payments` : ""}`, ...undoable }
        : { date, message: line, ...undoable });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      saving.current = false;
    }
  }

  async function remove() {
    if (!entry) return;
    if (trip) {
      const { removed } = await deleteTripItem(store, entry.id);
      changed();
      onDone?.();
      show({ message: `Deleted: ${entry.note || entry.category || "Expense"} ${formatMinor(entry.amount, entry.currency)}`, undo: async () => { await restoreTripItems(store, removed); }, failed: UNDO_FAILED.delete });
      return;
    }
    await deleteEntry(store, monthOf(entry.date), entry.id);
    changed();
    onDone?.();
    show({ message: `Deleted: ${entry.note || entry.category || "Expense"} ${formatMinor(entry.amount, entry.currency)}`, undo: async () => { await restoreEntry(store, monthOf(entry.date), entry.id); }, failed: UNDO_FAILED.delete });
  }

  // Picked names as [key, shown name], spelled as the live person when there is one.
  const picks = nameList.map((n) => [n.toLowerCase(), people.find((p) => p.name.toLowerCase() === n.toLowerCase())?.name ?? n] as const);
  // One chip per live person (names that differ only in case share a key), then picked names not saved yet.
  const chips = [...new Map(people.map((p) => [p.name.toLowerCase(), p.name])).values(), ...picks.filter(([k]) => !people.some((p) => p.name.toLowerCase() === k)).map(([, n]) => n)];
  const tap = (n: string) => {
    const next = toggleName(names, n);
    setNames(next);
    const p = payerAfter(paidBy, mode, next, kept);
    setPaidBy(p);
    setMode(modeAfterPayer(mode, p));
  };
  // Picking who paid swaps a mode that no longer fits (They owe and I owe), so no invalid pair can be saved.
  const pickPayer = (k: string) => {
    setPaidBy(k);
    setMode(modeAfterPayer(mode, k));
  };
  // Who owes whom before Save, worked out by the same code Save uses.
  const preview = split && entry?.kind !== "income"
    ? splitPreview({ names, paidBy, mode, custom, kept }, amount, currency || settings.defaultCurrency, people, entry ? "one-off" : kind, count, entry?.split ? { amount: entry.amount, split: entry.split } : undefined)
    : undefined;
  const add = () => {
    setNames(addName(names, newName, people));
    setNewName("");
  };

  // An Again chip's split in the form's terms: names of live people (a removed person drops the split).
  const againSplit = (a: Again) => {
    if (!a.split) return undefined;
    const names = a.split.people.map((id) => people.find((p) => p.id === id)?.name);
    if (names.some((x) => !x)) return undefined;
    const payer = a.split.paidBy === "me" ? "me" : people.find((p) => p.id === a.split!.paidBy)?.name.toLowerCase();
    return payer ? { names: names as string[], paidBy: payer, mode: a.split.mode } : undefined;
  };
  const againWords = (a: Again) => {
    const s = againSplit(a);
    if (!s) return a.category ?? "";
    const who = s.names.filter((x) => x.toLowerCase() !== s.paidBy);
    return s.paidBy === "me" ? `${MODE_LABEL[s.mode]} with ${who.join(" and ")}` : `${MODE_LABEL[s.mode]}, ${s.names.find((x) => x.toLowerCase() === s.paidBy)} paid`;
  };
  // Picked while the form still holds what the chip filled; a second tap clears it.
  const againOn = (a: Again) => {
    if (note !== a.note || (a.category && category !== a.category)) return false;
    const s = againSplit(a);
    if (!s) return !split;
    return split && paidBy === s.paidBy && mode === s.mode && namesOf(names).map((x) => x.toLowerCase()).sort().join() === s.names.map((x) => x.toLowerCase()).sort().join();
  };
  const pickAgain = (a: Again) => {
    if (againOn(a)) {
      setNote(""); setSplit(false); setNames(""); setPaidBy("me"); setMode("half"); setCustom({}); setCatSource(undefined);
      if (startCat.name) setCategory(startCat.name);
      return;
    }
    setNote(a.note);
    if (a.category) { setCategory(a.category); setCatSource({ name: a.category, from: `from ${a.note}` }); }
    const s = againSplit(a);
    setSplit(!!s); setNames(s ? s.names.join(", ") : ""); setPaidBy(s?.paidBy ?? "me"); setMode(s?.mode ?? "half"); setCustom({});
  };

  return {
    changed,
    show,
    entry,
    d,
    again,
    setAgain,
    catSource,
    setCatSource,
    settings,
    setSettings,
    people,
    setPeople,
    accounts,
    setAccounts,
    amount,
    setAmount,
    currency,
    setCurrency: pickCurrency,
    rate,
    setRate,
    category,
    setCategory,
    note,
    setNote,
    date,
    setDate,
    accountId,
    setAccountId,
    startAcct,
    setStartAcct,
    startCat,
    setStartCat,
    kind,
    setKind,
    freq,
    setFreq,
    count,
    setCount,
    end,
    setEnd,
    nextBill,
    setNextBill,
    split,
    setSplit,
    paidBy,
    setPaidBy,
    mode,
    setMode,
    names,
    setNames,
    newName,
    setNewName,
    custom,
    setCustom,
    kept,
    setKept,
    error,
    setError,
    foreign,
    nameList,
    someoneElsePaid,
    needsAccount,
    card,
    validDate,
    billable,
    nextCut,
    save,
    remove,
    picks,
    chips,
    tap,
    pickPayer,
    preview,
    add,
    againSplit,
    againWords,
    againOn,
    pickAgain,
  };
}
