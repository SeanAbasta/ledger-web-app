import { useEffect, useRef, useState, type ReactNode } from "react";
import { list, listAll, remove, restore, saveSettings, upsert, getSettings } from "../../data/collections";
import { moveAndRemove, reassignAccounts } from "../../data/accountMove";
import { CURRENCIES } from "../../data/currencies";
import { formatMinor } from "../../data/money";
import type { Account, Defaults, Entry, Person, Rule, Settings as S, TripsFile } from "../../data/schema";
import { DEFAULT_DUE_DAYS, DEFAULT_SETTINGS, isCard } from "../../data/schema";
import { bundleText, parseBundle, type Bundle } from "../../data/bundle";
import { entriesCsv, exportBundle, importBundle, validateBundle } from "../../data/exportImport";
import { loadAllEntries } from "../../data/months";
import { loadTripsFile } from "../../data/trips";
import { accountBalances } from "../../data/accounts";
import { nonZero } from "../../data/balances";
import { today } from "../../data/dates";
import { accountUsage, orphans, personUsage, usageText } from "../../data/usage";
import { itemsToDate } from "../../data/world";
import { daysLeft } from "../../sync/config";
import { AccountOptions } from "../../ui/AccountOptions";
import { CARD_COLORS, CARD_COLOR_LABEL, cardColor, type CardColor } from "../../ui/cardColor";
import { downloadText } from "../../ui/download";
import { CloseIcon, NextIcon, PrevIcon } from "../../ui/icons";
import { useLedger } from "../../ui/Ledger";
import { MoneyInput } from "../../ui/MoneyInput";
import { shownMoney } from "../../ui/shownMoney";
import { useNav } from "../../ui/nav";
import { Segmented } from "../../ui/Segmented";
import { loadShortcutsOn, saveShortcutsOn } from "../../ui/shortcuts";
import { useSync } from "../../ui/Sync";
import { bannerSyncs, thisDevice } from "../../ui/SyncBanner";
import { useShell } from "../../ui/shell";
import { applyTextSize, loadTextSize, saveTextSize, TEXT_SIZES, type TextSize } from "../../ui/textSize";
import { applyTheme, loadTheme, saveTheme, THEMES, type Theme } from "../../ui/theme";
import { loadKeepUndo, saveKeepUndo } from "../../ui/undoPref";
import { accountEdit, accountFieldsOf, cardEdit, cardFieldsOf, freshFields, newAccountOf, plain, type AccountFields, type CardFields, removeBankWords } from "./accountEdit";
import { Ask } from "./Ask";
import { healthOf, sinceWords, syncedWords, tokenExpiry, type Health } from "./health";

/** "today, 1:42 pm" as a row's value: "Today, 1:42 pm". */
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
const shortDay = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/**
 * Data health, at the top of Settings, only while there is no recent backup of any kind: not backed up yet, or
 * not lately. Everything else is said in grey beside "Backup", and sync trouble has the message at the top.
 */
function HealthCard({ connected, lastSynced, lastExported, onSync, onCopy, onSetup, syncElsewhere, quiet }: { connected: boolean; lastSynced?: string; lastExported?: string; onSync: () => void; onCopy: () => void; onSetup: () => void; syncElsewhere?: boolean; quiet?: boolean }) {
  const now = new Date();
  const synced = lastSynced ? syncedWords(lastSynced, now) : "never";
  const [title, body] = connected
    ? ["Not backed up lately", `Last synced ${synced}. Last copy saved: ${sinceWords(lastExported, now)}.`]
    : ["Not backed up yet", `Your data is only on this ${thisDevice()}.`];
  return (
    <div className="setmsg warn" role="status">
      <b>{title}</b>
      <span>{body}</span>
      <div className="setacts">
        {connected ? !syncElsewhere && <button type="button" className="sbtn fill" onClick={onSync}>Sync now</button>
          // The Sync page beside it has its own filled button.
          : <button type="button" className={quiet ? "sbtn" : "sbtn fill"} onClick={onSetup}>Set up sync</button>}
        <button type="button" className="sbtn" onClick={onCopy}>Save a copy</button>
      </div>
    </div>
  );
}

/** The backup's state in a few grey words, beside "Backup". */
function backupWords(h: Health, connected: boolean, lastExported?: string): string {
  const file = lastExported ? `file saved ${sinceWords(lastExported, new Date())}` : "no file saved";
  const state = h.state === "healthy" ? (connected ? "Safe on GitHub" : "") : h.state === "waiting" ? "Waiting to sync" : "";
  return state ? `${state}, ${file}` : lastExported ? `Saved ${sinceWords(lastExported, new Date())}` : "Never saved";
}

/** "Saved" for a moment next to a field after a real change. */
const SavedTick = ({ on }: { on?: boolean }) => (on ? <span className="savedtick" role="status">Saved</span> : null);

/** A row that opens something: what it is, what it holds, and a chevron. */
function Go({ label, sub, value, lead, onClick }: { label: ReactNode; sub?: string; value?: ReactNode; lead?: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="setrow" onClick={onClick}>
      {lead}
      <span className="m">{label}{sub && <small>{sub}</small>}</span>
      {value !== undefined && <span className="a">{value}</span>}
      <NextIcon />
    </button>
  );
}

/** A number field is about 100 px and widens so a long amount is read in full. */
const grow = (typed: string) => ({ width: `max(100px, ${typed.length + Math.floor(typed.length / 3) + 1}ch)` });

const enterLeaves = (e: React.KeyboardEvent<HTMLElement>) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.target.blur(); };

function AccountPage({ a, base, saved, taken, onSave, onRemove }: { a: Account; base: string; saved?: boolean; taken: (name: string) => boolean; onSave: (a: Account) => void; onRemove: () => void }) {
  const [name, setName] = useState(a.name);
  const [currency, setCurrency] = useState(a.currency);
  const [opening, setOpening] = useState(plain(a.openingBalance, a.currency));
  const [rate, setRate] = useState(a.rate ?? "");
  // The row is keyed by id only, so it stays mounted (and focused) after a save. When the stored account
  // changes, every field but the one being typed in takes the stored value.
  const focused = useRef<keyof AccountFields | undefined>(undefined);
  const seen = useRef(a.updatedAt);
  useEffect(() => {
    if (seen.current === a.updatedAt) return;
    seen.current = a.updatedAt;
    const f = freshFields({ name, currency, opening, rate }, accountFieldsOf(a), focused.current);
    setName(f.name); setCurrency(f.currency); setOpening(f.opening); setRate(f.rate);
  }, [a]);
  const track = (k: keyof AccountFields) => ({ onFocus: () => { focused.current = k; }, onBlur: () => { focused.current = undefined; commit(); } });
  // Only a real change is saved (an unchanged blur writes nothing); an unreadable balance is ignored, as before.
  const [error, setError] = useState("");
  const commit = (over: Partial<{ name: string; currency: string; opening: string; rate: string }> = {}) => {
    setError("");
    if (name.trim() !== a.name && taken(name)) { setError(`There is already an account or card named ${name.trim()}`); return setName(a.name); }
    const r = accountEdit(a, { name, currency, opening, rate, ...over }, base);
    if (r && "account" in r) onSave(r.account);
  };
  // The opening balance is what the account held before the first entry logged on it; today's bank
  // balance would count earlier entries twice.
  return (
    <div className="setform" onKeyDown={enterLeaves}>
      <label className="setf"><span className="m">Name<SavedTick on={saved} /></span>
        <input className="text" aria-label="Account name" value={name} onChange={(e) => setName(e.target.value)} {...track("name")} /></label>
      <label className="setf"><span className="m">Currency</span>
        <select aria-label="Currency" value={currency} onChange={(e) => { setCurrency(e.target.value); commit({ currency: e.target.value }); }}>
          {[...new Set([...CURRENCIES, currency])].map((c) => <option key={c}>{c}</option>)}
        </select></label>
      <label className="setf"><span className="m">Balance at the start<small>Before your first entry in Ledger</small></span>
        <MoneyInput style={grow(opening)} aria-label="Balance before your first entry" placeholder="0" allowNegative currency={currency} value={opening} onChange={setOpening} {...track("opening")} /></label>
      {currency !== base && (
        <label className="setf"><span className="m">{base} per 1 {currency}</span>
          <input style={grow(rate)} aria-label={`${base} per 1 ${currency}`} inputMode="decimal" placeholder="Rate" value={rate} onChange={(e) => setRate(e.target.value)} {...track("rate")} /></label>
      )}
      {error && <p className="err" role="alert">{error}</p>}
      <div className="setfoot"><button type="button" className="sbtn red" onClick={onRemove}>Remove account</button></div>
    </div>
  );
}

/** A credit card: cut-off day, due days, optional limit, what was owed when it was added and its colour. Always in the base currency. */
function CardPage({ a, base, color, saved, taken, onSave, onRemove }: { a: Account; base: string; color: CardColor; saved?: boolean; taken: (name: string) => boolean; onSave: (a: Account) => void; onRemove: () => void }) {
  const [name, setName] = useState(a.name);
  const [day, setDay] = useState(String(a.statementDay ?? ""));
  const [dueDays, setDueDays] = useState(String(a.dueDays ?? DEFAULT_DUE_DAYS));
  const [limit, setLimit] = useState(a.limit !== undefined ? plain(a.limit, base) : "");
  const [owed, setOwed] = useState(a.openingBalance ? plain(-a.openingBalance, base) : "");
  const [error, setError] = useState("");
  // Keyed by id only (see AccountRow): a stored change refreshes every field but the focused one.
  const focused = useRef<keyof CardFields | undefined>(undefined);
  const seen = useRef(a.updatedAt);
  useEffect(() => {
    if (seen.current === a.updatedAt) return;
    seen.current = a.updatedAt;
    const f = freshFields({ name, day, dueDays, limit, owed }, cardFieldsOf(a, base), focused.current);
    setName(f.name); setDay(f.day); setDueDays(f.dueDays); setLimit(f.limit); setOwed(f.owed);
  }, [a, base]);
  const track = (k: keyof CardFields) => ({ onFocus: () => { focused.current = k; }, onBlur: () => { focused.current = undefined; commit(); } });
  // Saves from the fields as typed, so tapping a colour right after typing a name keeps the name.
  // Only a real change is saved (an unchanged blur writes nothing).
  const commit = (extra: Partial<Account> = {}) => {
    setError("");
    if (name.trim() !== a.name && taken(name)) { setError(`There is already an account or card named ${name.trim()}`); return setName(a.name); }
    const r = cardEdit(a, { name, day, dueDays, limit, owed }, base, extra);
    if (r && "error" in r) return setError(r.error);
    if (r) onSave(r.account);
  };
  return (
    <div className="setform" onKeyDown={enterLeaves}>
      <label className="setf"><span className="m">Name<SavedTick on={saved} /></span>
        <input className="text" aria-label="Card name" value={name} onChange={(e) => setName(e.target.value)} {...track("name")} /></label>
      <label className="setf"><span className="m">Statement day</span><input aria-label="Cut-off day" inputMode="numeric" placeholder="1 to 31" value={day} onChange={(e) => setDay(e.target.value)} {...track("day")} /></label>
      <label className="setf"><span className="m">Days until due</span><input aria-label="Days from cut-off to due date" inputMode="numeric" value={dueDays} onChange={(e) => setDueDays(e.target.value)} {...track("dueDays")} /></label>
      <label className="setf"><span className="m">Credit limit</span><MoneyInput style={grow(limit)} aria-label="Credit limit" placeholder="Optional" currency={base} value={limit} onChange={setLimit} {...track("limit")} /></label>
      <label className="setf"><span className="m">Owed before Ledger<small>What the card owed on your first day here</small></span><MoneyInput style={grow(owed)} aria-label="Owed before Ledger" placeholder="0" currency={base} value={owed} onChange={setOwed} {...track("owed")} /></label>
      <span className="setlab">Color</span>
      <div className="setswatches" role="radiogroup" aria-label={`${a.name} color`}>
        {CARD_COLORS.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === color} aria-label={CARD_COLOR_LABEL[c]} className={c === color ? `setswatch face-${c} on` : `setswatch face-${c}`} onClick={() => c !== color && commit({ color: c })} />
        ))}
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      <div className="setfoot"><button type="button" className="sbtn red" onClick={onRemove}>Remove card</button></div>
    </div>
  );
}

/** A person's page: the name, where you stand, and removing them. */
function PersonPage({ p, balance, saved, taken, onSave, onRemove }: { p: Person; balance: string; saved?: boolean; taken: (name: string) => boolean; onSave: (p: Person) => void; onRemove: () => void }) {
  const [name, setName] = useState(p.name);
  const [error, setError] = useState("");
  useEffect(() => { setName(p.name); }, [p.name]);
  function commit() {
    setError("");
    const next = name.trim();
    if (next === p.name) return;
    if (!next) return setName(p.name);
    if (taken(next)) { setError(`There is already a person named ${next}`); return setName(p.name); }
    onSave({ ...p, name: next });
  }
  return (
    <div className="setform" onKeyDown={enterLeaves}>
      <label className="setf"><span className="m">Name<SavedTick on={saved} /></span>
        <input className="text" aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} onBlur={commit} /></label>
      <div className="setf"><span className="m">Balance</span><span className="v">{balance}</span></div>
      {error && <p className="err" role="alert">{error}</p>}
      <div className="setfoot"><button type="button" className="sbtn red" onClick={onRemove}>Remove person</button></div>
    </div>
  );
}

export type Page = "accounts" | "people" | "general" | "sync";
/** Settings opens on a short list of pages. */
export const PAGES: [Page, string][] = [["accounts", "Accounts and cards"], ["people", "People and categories"], ["sync", "Sync and backup"], ["general", "Look and currency"]];
const THEME_WORD = (t: Theme, device: string) => (t === "light" ? "Light" : t === "dark" ? "Dark" : `Match ${device}`);
const TEXT_LABEL: Record<TextSize, string> = { default: "Default", large: "Large", larger: "Larger" };

export function Settings({ onSetup }: { onSetup: () => void }) {
  const { store, rev, changed, refresh } = useLedger();
  const { config, status, engine, disconnect, readOnly } = useSync();
  const { screen, go, back, canBack } = useNav();
  const { openSync } = useShell();
  const [lastExported, setLastExported] = useState<string>();
  const [lastSynced, setLastSynced] = useState<string>();
  const [incoming, setIncoming] = useState<Bundle>();
  const [backupMsg, setBackupMsg] = useState("");
  const [theme, setThemeState] = useState<Theme>(loadTheme);
  const [keepUndo, setKeepUndo] = useState(loadKeepUndo);
  const [textSize, setTextSize] = useState<TextSize>(loadTextSize);
  const [keys, setKeys] = useState(loadShortcutsOn);
  // Keyboard shortcuts are a computer thing: the switch shows where there is a fine pointer and hover.
  const computer = typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;
  const [confirm, setConfirm] = useState<"pull" | "remove">();
  // A person or account that is in use: removing it asks first and says what it affects.
  // An account in use can first move its entries, plans and defaults to `targets` (same kind; banks in the same currency).
  const [drop, setDrop] = useState<{ kind: "people" | "accounts"; id: string; name: string; lines: string[]; note?: string; targets?: Account[]; none?: string }>();
  const [moveTo, setMoveTo] = useState("");
  const [dropErr, setDropErr] = useState("");
  const [refs, setRefs] = useState<{ entries: Entry[]; rules: Rule[]; trips: TripsFile }>({ entries: [], rules: [], trips: { trips: [], tripItems: [] } });
  const [s, setS] = useState<S>(DEFAULT_SETTINGS);
  const [people, setPeople] = useState<Person[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  // Removed accounts, newest removed first, so one can be brought back with the same id.
  const [removed, setRemoved] = useState<Account[]>([]);
  // Category chips show their ✕ only in Edit mode, so a stray tap cannot remove one.
  const [editCats, setEditCats] = useState(false);
  // Adding asks for the name first, in a small box with the keyboard open.
  const [naming, setNaming] = useState<"bank" | "card" | "person" | "category">();
  const [newName, setNewName] = useState("");
  const [nameError, setNameError] = useState("");
  const [fix, setFix] = useState(false);
  const [fixTo, setFixTo] = useState("");
  const wide = useWide();

  useEffect(() => {
    (async () => {
      setS(await getSettings(store));
      setPeople(await list(store, "people"));
      const all = await listAll(store, "accounts");
      setAccounts(all.filter((a) => !a.deleted));
      setRemoved(all.filter((a) => a.deleted).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)));
      // What refers to people and accounts, so removing one in use asks first.
      const [entries, rules, trips] = await Promise.all([loadAllEntries(store), list(store, "rules") as Promise<Rule[]>, loadTripsFile(store)]);
      setRefs({ entries, rules, trips });
      setLastExported(await store.getMeta<string>("lastExported"));
      setLastSynced(await store.getMeta<string>("lastSynced"));
    })();
  }, [store, rev, status.lastSynced]);

  const save = async (patch: Partial<S>) => { await saveSettings(store, patch); changed(); };
  // Rows (accounts, cards, people) that just saved a real change show "Saved" for 1.5 s.
  const [savedIds, setSavedIds] = useState<Record<string, true>>({});
  const tickTimers = useRef(new Map<string, number>());
  useEffect(() => () => { for (const t of tickTimers.current.values()) window.clearTimeout(t); }, []);
  const markSaved = (id: string) => {
    setSavedIds((x) => ({ ...x, [id]: true }));
    window.clearTimeout(tickTimers.current.get(id));
    tickTimers.current.set(id, window.setTimeout(() => setSavedIds(({ [id]: _gone, ...rest }) => rest), 1500));
  };
  const saveDefault = (patch: Defaults) => save({ defaults: { ...s.defaults, ...patch } });
  const banks = accounts.filter((a) => !isCard(a));
  // A default whose account or category was removed shows as unset; new items then start as if none was set.
  const shown = (id: string | undefined, from: Account[]) => (id && from.some((a) => a.id === id) ? id : "");
  const stamp = () => new Date().toISOString().slice(0, 10);

  async function removeNow(kind: "people" | "accounts", id: string) {
    await remove(store, kind, id);
    setDrop(undefined);
    changed();
    left();
  }
  async function moveThenRemove(id: string) {
    setDropErr("");
    try {
      await moveAndRemove(store, id, moveTo);
      setDrop(undefined);
      changed();
      left();
    } catch (e) {
      setDropErr(e instanceof Error ? e.message : "Could not move");
    }
  }
  function askAccount(d: NonNullable<typeof drop>) {
    setMoveTo(d.targets?.[0]?.id ?? "");
    setDropErr("");
    setDrop(d);
  }
  function askRemovePerson(p: Person) {
    const u = personUsage(p.id, refs.entries, refs.rules, itemsToDate(refs, today()), refs.trips);
    const owed = nonZero(u.owed);
    if (!u.entries && !u.plans && !u.trips && !owed.length) return void removeNow("people", p.id);
    const amts = (xs: [string, number][]) => xs.map(([c, v]) => formatMinor(Math.abs(v), c)).join(" and ");
    const theyOwe = owed.filter(([, v]) => v > 0);
    const iOwe = owed.filter(([, v]) => v < 0);
    const on = usageText(u);
    setDrop({ kind: "people", id: p.id, name: p.name, lines: [
      [on && `${p.name} is on ${on}.`, theyOwe.length ? `${p.name} owes you ${amts(theyOwe)}.` : "", iOwe.length ? `You owe ${p.name} ${amts(iOwe)}.` : "", !owed.length ? "Settled up." : ""].filter(Boolean).join(" "),
      `The entries stay in the Ledger and keep the split, but ${p.name} leaves People${owed.length ? ", Owed to you and the forecast" : ""}. Adding ${p.name} again makes a new person; it does not bring these back.`,
    ] });
  }
  function askRemoveAccount(a: Account) {
    const u = accountUsage(a.id, refs.entries, refs.rules, refs.trips);
    const on = usageText(u);
    const one = u.entries + u.plans + (u.trips ?? 0) === 1;
    const use = `${on} ${one ? "uses" : "use"} ${a.name}.`;
    const counts = `${one ? "it counts" : "they count"} as Other`;
    if (isCard(a)) {
      if (!u.entries && !u.plans && !u.trips) return void removeNow("accounts", a.id);
      const targets = accounts.filter((x) => isCard(x) && x.id !== a.id);
      const goes = a.openingBalance ? ` The ${formatMinor(-a.openingBalance, a.currency)} owed at the start goes with the card.` : "";
      return askAccount({ kind: "accounts", id: a.id, name: a.name, targets, none: "Add another card to move them to.",
        lines: [targets.length ? `${use} Move ${one ? "it" : "them"} to another card first, so your totals stay right.` : use],
        note: `${targets.length ? "Without moving" : "If you remove it"}, ${counts}, not as card charges.${goes}` });
    }
    const balance = accountBalances([a], itemsToDate(refs, today()), s.baseCurrency).accounts[0]?.balance ?? a.openingBalance;
    if (!u.entries && !u.plans && !u.trips && !balance && !a.openingBalance) return void removeNow("accounts", a.id);
    const leaves = a.openingBalance ? `the ${shownMoney(a.openingBalance, a.currency)} opening balance leaves your total` : "";
    if (!on) {
      return askAccount({ kind: "accounts", id: a.id, name: a.name, lines: [
        `${a.name} has a balance of ${shownMoney(balance, a.currency)}.`,
        leaves ? `Its opening balance of ${shownMoney(a.openingBalance, a.currency)} leaves your total.` : "",
      ].filter(Boolean) });
    }
    // Same currency, so the total stays the same.
    const targets = banks.filter((x) => x.id !== a.id && x.currency === a.currency);
    const words = removeBankWords(use, one, a.openingBalance ? shownMoney(a.openingBalance, a.currency) : "");
    askAccount({ kind: "accounts", id: a.id, name: a.name, targets, none: `Add another ${a.currency} bank account to move them to.`,
      lines: [targets.length ? words.line : use],
      note: targets.length ? words.note : `If you remove it, ${counts}${leaves ? ` and ${leaves}` : ""}.` });
  }

  async function exportJson() {
    downloadText(bundleText(await exportBundle(store)), `ledger-export-${stamp()}.json`);
    await store.setMeta("lastExported", new Date().toISOString());
    setLastExported(new Date().toISOString());
    setBackupMsg("");
    refresh(); // the gear's dot reads the same stamp
  }
  async function exportCsv() {
    downloadText(entriesCsv(await loadAllEntries(store), people, accounts), `ledger-entries-${stamp()}.csv`, "text/csv");
  }
  async function pickFile(f: File | undefined) {
    setBackupMsg("");
    if (!f) return;
    try {
      const b = parseBundle(await f.text());
      const errs = validateBundle(b);
      if (errs.length) throw new Error(`${errs[0]}${errs.length > 1 ? ` (and ${errs.length - 1} more)` : ""}`);
      setIncoming(b);
    } catch (e) {
      setBackupMsg(e instanceof Error && !/JSON/.test(e.message) ? `Cannot import: ${e.message}` : "That is not a Ledger export");
    }
  }
  async function doImport() {
    if (!incoming) return;
    try {
      const r = await importBundle(store, incoming);
      setBackupMsg(`Imported ${r.newEntries} new ${r.newEntries === 1 ? "entry" : "entries"}`);
      changed();
    } catch (e) {
      setBackupMsg(e instanceof Error ? e.message : "Import failed");
    }
    setIncoming(undefined);
  }

  const page = screen.sub as Page | undefined;
  const shownPage: Page | undefined = page ?? (wide ? "accounts" : undefined);
  const open = (p: Page, id?: string) => {
    setEditCats(false);
    // On a computer the list stays on the left, so picking another page swaps the right side.
    go({ tab: "Settings", sub: p, id }, { replace: wide && !!page && !id && !screen.id });
    window.scrollTo(0, 0);
  };
  /** Leave a removed account's or person's page. */
  const left = () => { if (!screen.id) return; if (canBack) back(); else go({ tab: "Settings", sub: shownPage }, { replace: true }); };

  const device = thisDevice();
  const same = (x: string, y: string) => x.trim().toLowerCase() === y.trim().toLowerCase();
  const takenAccount = (self?: string) => (name: string) => accounts.some((a) => a.id !== self && same(a.name, name));
  const takenPerson = (self?: string) => (name: string) => people.some((p) => p.id !== self && same(p.name, name));
  const startNaming = (kind: NonNullable<typeof naming>) => { setNewName(""); setNameError(""); setNaming(kind); };
  const NAMING = { bank: ["New account", "Add account"], card: ["New card", "Add card"], person: ["New person", "Add person"], category: ["New category", "Add category"] } as const;

  async function addNamed() {
    const name = newName.trim();
    if (!naming) return;
    if (!name) return setNameError("Type a name first");
    if (naming === "category") {
      const used = s.categories.find((c) => same(c, name));
      if (used) return setNameError(`There is already a category named ${used}`);
      await saveSettings(store, { categories: [...s.categories, name] });
    } else if (naming === "person") {
      if (takenPerson()(name)) return setNameError(`There is already a person named ${name}`);
      await upsert(store, "people", { name });
    } else {
      if (takenAccount()(name)) return setNameError(`There is already an account or card named ${name}`);
      const a = newAccountOf(name, s.baseCurrency, naming);
      if (!a) return;
      await upsert(store, "accounts", a);
    }
    changed();
    setNaming(undefined);
  }

  // Entries and plans still pointing at an account that was removed; "Move all" puts them on one that exists.
  const left_over = orphans(refs.entries, refs.rules, [...accounts, ...removed]);
  const leftCount = left_over.entries.length + left_over.rules.length;
  const goneName = left_over.ids.length === 1 ? removed.find((a) => a.id === left_over.ids[0])?.name : undefined;
  const fixTargets = accounts;
  const fixPick = fixTargets.some((a) => a.id === fixTo) ? fixTo : fixTargets[0]?.id ?? "";

  const balanceOf = (id: string) => {
    const owed = nonZero(personUsage(id, refs.entries, refs.rules, itemsToDate(refs, today()), refs.trips).owed);
    if (!owed.length) return "Settled up";
    return owed.map(([c, v]) => `${v > 0 ? "Owes you" : "You owe"} ${formatMinor(Math.abs(v), c)}`).join(", ");
  };

  const tokenDays = daysLeft(config);
  const synced = status.lastSynced ?? lastSynced;
  const health = healthOf({ connected: !!config, syncState: status.trouble === "offline" ? "offline" : status.state, tokenError: status.reason === "token", lastSynced: synced, lastExported, tokenDays, now: new Date() });
  const summary: Record<Page, string> = {
    accounts: `${n(banks.length, "bank account", "bank accounts")}, ${n(accounts.length - banks.length, "card", "cards")}`,
    people: `${n(people.length, "person", "people")}, ${n(s.categories.length, "category", "categories")}`,
    // A token about to run out, or run out, is said on the row that fixes it (the gear carries the dot).
    sync: health.state === "expiring" || health.state === "expired" ? `Token ${health.state === "expired" ? "expired" : tokenExpiry(tokenDays ?? 0)}`
      : config ? (status.state === "error" ? "Not syncing" : synced ? `Synced ${syncedWords(synced, new Date())}` : "Sync is on") : "Sync is off",
    general: `${THEME_WORD(theme, device)}, ${s.defaultCurrency}`,
  };

  const sheets = (
    <>
      {naming && (
        <Ask title={NAMING[naming][0]} locked onClose={() => setNaming(undefined)}>
          <form onSubmit={(e) => { e.preventDefault(); void addNamed(); }}>
            <label className="setname"><span>Name</span>
              <input autoFocus autoComplete="off" enterKeyHint="done" aria-label={naming === "card" ? "Card name" : naming === "bank" ? "Account name" : naming === "person" ? "Person name" : "Category name"} value={newName} onChange={(e) => { setNewName(e.target.value); setNameError(""); }} /></label>
            {naming === "bank" && <p className="setnamehelp">It starts in {s.baseCurrency === "PHP" ? "pesos" : s.baseCurrency} at 0. You can change both after.</p>}
            {naming === "card" && <p className="setnamehelp">You can set its statement day and limit after.</p>}
            {nameError && <p className="err" role="alert">{nameError}</p>}
            <button type="submit" className="sbtn fill big">{NAMING[naming][1]}</button>
          </form>
        </Ask>
      )}
      {incoming && (
        <Ask title="Bring in backup" onClose={() => setIncoming(undefined)}>
          <p>This adds what is in the file saved on {shortDay(incoming.exportedAt.slice(0, 10))}. Nothing here is deleted. If both have the same entry, the newer one is kept.</p>
          <button type="button" className="sbtn fill big" onClick={() => void doImport()}>Add it</button>
        </Ask>
      )}
      {drop && (
        <Ask title={`Remove ${drop.name}?`} locked onClose={() => setDrop(undefined)}>
          {drop.lines.map((l) => <p key={l}>{l}</p>)}
          {drop.targets && (drop.targets.length ? (
            <label className="setf"><span className="m">Move to</span>
              <select aria-label="Move to" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>{drop.targets.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          ) : <p className="mute">{drop.none}</p>)}
          {dropErr && <p className="err" role="alert">{dropErr}</p>}
          {!!drop.targets?.length && <button type="button" className="sbtn fill big" onClick={() => void moveThenRemove(drop.id)}>Move and remove</button>}
          {drop.note && <p className="setnote">{drop.note}</p>}
          <button type="button" className="sbtn red big" onClick={() => void removeNow(drop.kind, drop.id)}>{drop.targets?.length ? "Remove without moving" : "Remove"}</button>
        </Ask>
      )}
      {fix && leftCount > 0 && (
        <Ask title="Fix removed account" locked onClose={() => setFix(false)}>
          <p>{[left_over.entries.length ? n(left_over.entries.length, "entry", "entries") : "", left_over.rules.length ? n(left_over.rules.length, "plan", "plans") : ""].filter(Boolean).join(" and ")} still {leftCount === 1 ? "points" : "point"} at {goneName ? `${goneName}, which you removed` : "accounts you removed"}. Move {leftCount === 1 ? "it" : "them all"} to one account.</p>
          {left_over.entries.slice(0, 2).map((x) => (
            <div key={x.id} className="setf"><span className="m">{x.note || x.category || "Entry"}<small>{shortDay(x.date)}</small></span><span className="money">{formatMinor(x.amount, x.currency)}</span></div>
          ))}
          {left_over.entries.length > 2 && <p className="mute">and {left_over.entries.length - 2} more</p>}
          {fixTargets.length ? (
            <>
              <label className="setf"><span className="m">Move to</span>
                <select aria-label="Move to" value={fixPick} onChange={(e) => setFixTo(e.target.value)}><AccountOptions accounts={fixTargets} /></select></label>
              {dropErr && <p className="err" role="alert">{dropErr}</p>}
              <button type="button" className="sbtn fill big" onClick={async () => {
                setDropErr("");
                try { await reassignAccounts(store, left_over.ids, fixPick); setFix(false); changed(); }
                catch (e) { setDropErr(e instanceof Error ? e.message : "Could not move"); }
              }}>Move all {leftCount}</button>
            </>
          ) : <p className="mute">Add an account to move them to.</p>}
        </Ask>
      )}
      {confirm && (
        <Ask title={confirm === "pull" ? "Download again from GitHub" : "Turn off sync"} onClose={() => setConfirm(undefined)}>
          <p>{confirm === "pull"
            ? `Replaces this ${device} with what is on GitHub. Anything not yet synced is saved to Downloads first.`
            : `Wipes the token from this browser. Your data stays on this ${device}, but it will no longer sync.`}</p>
          <button type="button" className="sbtn fill big" onClick={() => { if (confirm === "pull") void engine.resolve("remote"); else disconnect(); setConfirm(undefined); }}>
            {confirm === "pull" ? "Download again" : "Turn off sync"}
          </button>
        </Ask>
      )}
    </>
  );

  const list_ = (
    <div className="setlist">
      {health.state === "unbacked" && <HealthCard connected={!!config} lastSynced={synced} lastExported={lastExported} onSync={openSync} onCopy={() => void exportJson()} onSetup={onSetup} syncElsewhere={bannerSyncs(status.trouble)} quiet={wide && shownPage === "sync"} />}
      <div className="setrows">
        {PAGES.map(([p, title]) => <Go key={p} label={title} sub={summary[p]} onClick={() => open(p)} />)}
      </div>
    </div>
  );

  const account = screen.id && page === "accounts" ? accounts.find((a) => a.id === screen.id) : undefined;
  const person = screen.id && page === "people" ? people.find((p) => p.id === screen.id) : undefined;
  const item = account ?? person;
  const saveItem = (kind: "accounts" | "people") => async (x: Account | Person) => { await upsert(store, kind, x); changed(); markSaved(x.id); };

  let content: ReactNode = null;
  if (account) {
    content = (
      <fieldset className="plain" disabled={readOnly}>
        {isCard(account)
          ? <CardPage key={account.id} a={account} base={s.baseCurrency} color={cardColor(account, accounts)} saved={!!savedIds[account.id]} taken={takenAccount(account.id)} onSave={saveItem("accounts")} onRemove={() => askRemoveAccount(account)} />
          : <AccountPage key={account.id} a={account} base={s.baseCurrency} saved={!!savedIds[account.id]} taken={takenAccount(account.id)} onSave={saveItem("accounts")} onRemove={() => askRemoveAccount(account)} />}
      </fieldset>
    );
  } else if (person) {
    content = (
      <fieldset className="plain" disabled={readOnly}>
        <PersonPage key={person.id} p={person} balance={balanceOf(person.id)} saved={!!savedIds[person.id]} taken={takenPerson(person.id)} onSave={saveItem("people")} onRemove={() => askRemovePerson(person)} />
      </fieldset>
    );
  } else if (shownPage === "accounts") {
    const balances = accountBalances(banks, itemsToDate(refs, today()), s.baseCurrency).accounts;
    const cards = accounts.filter(isCard);
    content = (
      <>
        <h2 className="seth">Bank accounts</h2>
        {!banks.length && <p className="mute">No bank accounts yet</p>}
        {banks.map((a) => <Go key={a.id} label={a.name} value={shownMoney(balances.find((b) => b.account.id === a.id)?.balance ?? a.openingBalance, a.currency)} onClick={() => open("accounts", a.id)} />)}
        <button type="button" className="setrow add" disabled={readOnly} onClick={() => startNaming("bank")}>Add account</button>
        <h2 className="seth">Cards</h2>
        {!cards.length && <p className="mute">No cards yet</p>}
        {cards.map((a) => <Go key={a.id} label={a.name} lead={<i className={`setface face-${cardColor(a, accounts)}`} aria-hidden="true" />} onClick={() => open("accounts", a.id)} />)}
        <button type="button" className="setrow add" disabled={readOnly} onClick={() => startNaming("card")}>Add card</button>
        {(removed.length > 0 || leftCount > 0) && (
          <>
            <h2 className="seth">Removed</h2>
            {removed.map((a) => (
              <div key={a.id} className="setf"><span className="m">{a.name}<small>{isCard(a) ? "Card" : a.currency === s.baseCurrency ? "Bank account" : `Bank account, ${a.currency}`}</small></span>
                <button type="button" className="sbtn" disabled={readOnly} aria-label={`Restore ${a.name}`} onClick={async () => { await restore(store, "accounts", a.id); changed(); }}>Restore</button></div>
            ))}
            {leftCount > 0 && <button type="button" className="setrow add" disabled={readOnly} onClick={() => { setDropErr(""); setFix(true); }}>Fix removed account ({leftCount})</button>}
          </>
        )}
        <h2 className="seth">New entries start with</h2>
        <fieldset className="plain" disabled={readOnly}>
          {accounts.length > 0 && (
            <label className="setf"><span className="m">Expenses</span>
              <select value={shown(s.defaults?.expense, accounts)} onChange={(e) => void saveDefault({ expense: e.target.value || undefined })}>
                <option value="">Pick each time</option><AccountOptions accounts={accounts} />
              </select></label>
          )}
          {banks.length > 0 && (
            <>
              <label className="setf"><span className="m">Income</span>
                <select value={shown(s.defaults?.income, banks)} onChange={(e) => void saveDefault({ income: e.target.value || undefined })}>
                  <option value="">First bank account</option>{banks.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select></label>
              <label className="setf"><span className="m">Card payments from</span>
                <select value={shown(s.defaults?.cardPayment, banks)} onChange={(e) => void saveDefault({ cardPayment: e.target.value || undefined })}>
                  <option value="">Salary account</option>{banks.filter((a) => a.currency === s.baseCurrency).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select></label>
            </>
          )}
          <label className="setf"><span className="m">Category</span>
            <select value={s.defaults?.category && s.categories.includes(s.defaults.category) ? s.defaults.category : s.categories[0] ?? ""} onChange={(e) => void saveDefault({ category: e.target.value })}>
              {s.categories.map((c) => <option key={c}>{c}</option>)}
            </select></label>
          <div className="setf"><span className="m">Use the last one used<small>Replaces the four above, on this {device}</small></span>
            <button type="button" className={`toggle ${s.defaults?.lastUsed ? "on" : ""}`} aria-pressed={!!s.defaults?.lastUsed} aria-label="Use the last one used" onClick={() => void saveDefault({ lastUsed: !s.defaults?.lastUsed || undefined })}><i /></button></div>
        </fieldset>
      </>
    );
  } else if (shownPage === "people") {
    content = (
      <>
        <h2 className="seth">People</h2>
        {people.map((p) => <Go key={p.id} label={p.name} onClick={() => open("people", p.id)} />)}
        <button type="button" className="setrow add" disabled={readOnly} onClick={() => startNaming("person")}>Add person</button>
        <h2 className="seth">Categories<button type="button" className="link" aria-pressed={editCats} disabled={readOnly} onClick={() => setEditCats(!editCats)}>{editCats ? "Done" : "Edit"}</button></h2>
        <div className="setcats">
          {s.categories.map((c) => editCats
            ? <button key={c} type="button" className="setcat" aria-label={`Remove ${c}`} disabled={readOnly} onClick={() => void save({ categories: s.categories.filter((x) => x !== c) })}>{c}<CloseIcon /></button>
            : <span key={c} className="setcat">{c}</span>)}
          {!editCats && <button type="button" className="setcat add" disabled={readOnly} aria-label="Add category" onClick={() => startNaming("category")}>Add</button>}
        </div>
      </>
    );
  } else if (shownPage === "general") {
    content = (
      <fieldset className="plain" disabled={readOnly}>
        <span className="setlab">Colors</span>
        <Segmented label="Colors" value={theme} options={THEMES} labels={{ light: "Light", dark: "Dark", auto: `Match ${device}` }} onChange={(x) => { setThemeState(x); saveTheme(x); applyTheme(x); }} />
        <span className="setlab">Text size</span>
        <Segmented label="Text size" value={textSize} options={TEXT_SIZES} labels={TEXT_LABEL} onChange={(x) => { setTextSize(x); saveTextSize(x); applyTextSize(x); }} />
        {/* A live sample, in the sizes the app uses. */}
        <p className="setsample" aria-hidden="true"><span>Coffee</span><span className="money">₱250.00</span></p>
        <label className="setf"><span className="m">New expenses start in</span>
          <select value={s.defaultCurrency} onChange={(e) => void save({ defaultCurrency: e.target.value })}>
            {[...new Set([...CURRENCIES, s.defaultCurrency])].map((c) => <option key={c}>{c}</option>)}
          </select></label>
        <div className="setf"><span className="m">Totals are in</span><span className="v">{s.baseCurrency}</span></div>
        <div className="setf"><span className="m">Keep Undo until I close it<small>Otherwise it stays for 8 seconds</small></span>
          <button type="button" className={`toggle ${keepUndo ? "on" : ""}`} aria-pressed={keepUndo} aria-label="Keep Undo until I close it" onClick={() => { setKeepUndo(!keepUndo); saveKeepUndo(!keepUndo); }}><i /></button></div>
        {computer && (
          <div className="setf"><span className="m">Keyboard shortcuts<small>N new, / search, [ and ] previous and next, T today</small></span>
            <button type="button" className={`toggle ${keys ? "on" : ""}`} aria-pressed={keys} aria-label="Keyboard shortcuts" onClick={() => { setKeys(!keys); saveShortcutsOn(!keys); }}><i /></button></div>
        )}
      </fieldset>
    );
  } else if (shownPage === "sync") {
    content = (
      <>
        <h2 className="seth">Sync<span>{config ? "On" : "Off"}</span></h2>
        {config ? (
          <>
            <div className="setf"><span className="m">Last synced</span><span className="v">{synced ? cap(syncedWords(synced, new Date())) : "Never"}</span></div>
            <div className="setf"><span className="m nowrap">Saved in</span><span className="v cut" title={`${config.owner}/${config.repo}`}>{config.owner}/{config.repo}</span></div>
            <div className="setf"><span className="m">Token</span><span className="v">{tokenLine(tokenDays, config.tokenExpires)}</span></div>
            {status.trouble && status.trouble !== "offline" && status.message && <div className="setf"><span className="m nowrap">Why sync stopped</span><span className="v">{status.message}</span></div>}
            {/* One way to sync: the message at the top, or the box beside the list, has it already. */}
            {!bannerSyncs(status.trouble) && !(wide && health.state === "unbacked") && <button type="button" className="sbtn fill big" onClick={openSync}>Sync now</button>}
            <button type="button" className="setrow" disabled={readOnly} onClick={onSetup}><span className="m">Replace token</span><NextIcon /></button>
            <button type="button" className="setrow" disabled={readOnly} onClick={() => setConfirm("pull")}><span className="m">Download again from GitHub</span><NextIcon /></button>
            <button type="button" className="setrow off" disabled={readOnly} onClick={() => setConfirm("remove")}><span className="m">Turn off sync on this {device}</span></button>
          </>
        ) : (
          <>
            <p className="mute setintro">Keeps your phone and computer the same, through your own GitHub.</p>
            <button type="button" className="sbtn fill big" disabled={readOnly} onClick={onSetup}>Connect GitHub</button>
          </>
        )}
        <h2 className="seth">Backup<span>{backupWords(health, !!config, lastExported)}</span></h2>
        <button type="button" className="setrow" onClick={() => void exportJson()}><span className="m">Save a backup file</span><NextIcon /></button>
        <button type="button" className="setrow" onClick={() => void exportCsv()}><span className="m">Save as a spreadsheet</span><NextIcon /></button>
        <label className={readOnly ? "setrow file off-now" : "setrow file"}><span className="m">Bring in a backup file</span><NextIcon />
          <input type="file" accept=".json,application/json" disabled={readOnly} onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {backupMsg && <p className="mute" role="status">{backupMsg}</p>}
      </>
    );
  }

  const title = item ? item.name : shownPage ? PAGES.find(([p]) => p === shownPage)![1] : "Settings";
  if (wide) {
    return (
      <div className="setwide">
        <div className="setside"><h1 className="settitle">Settings</h1>{list_}</div>
        <section className="setpane" aria-label={title}>
          <h2 className="settitle">
            {item && <button type="button" className="backbtn" aria-label="Back" onClick={left}><PrevIcon /></button>}
            {title}
          </h2>
          {content}
        </section>
        {sheets}
      </div>
    );
  }
  return (
    <div className="setcol">
      {shownPage ? content : list_}
      {sheets}
    </div>
  );
}

function tokenLine(days: number | undefined, date?: string): string {
  if (days === undefined) return "No expiry date saved";
  if (days < 0) return `Expired ${date}`;
  return `Expires in ${days} ${days === 1 ? "day" : "days"}`;
}

/** A computer window wide enough for the list and a page side by side. */
function useWide(): boolean {
  const q = "(min-width: 900px)";
  const [wide, setWide] = useState(() => typeof matchMedia === "function" && matchMedia(q).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const m = matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}
