import { useEffect, useMemo, useState } from "react";
import { getSettings, list } from "../../data/collections";
import { nonZero, personLines, statementOf, sumBy, type Line } from "../../data/balances";
import { labelShort, today } from "../../data/dates";
import { addEntry, deleteEntry, loadAllEntries } from "../../data/months";
import { formatMinor, parseMinor } from "../../data/money";
import { ledgerItems } from "../../data/rules";
import { isCard, type Account, type Person, type Rule } from "../../data/schema";
import { BigAmount } from "../../ui/Amount";
import { NextIcon } from "../../ui/icons";
import { useLedger } from "../../ui/Ledger";
import { MoneyInput } from "../../ui/MoneyInput";
import { ScreenHeader } from "../../ui/ScreenHeader";
import { Segmented } from "../../ui/Segmented";
import { Sheet } from "../../ui/Sheet";
import { SyncBanner } from "../../ui/SyncBanner";
import { useSync } from "../../ui/Sync";
import { UNDO_FAILED, useToast } from "../../ui/Toast";
import { useWide } from "../../ui/useWide";
import { modeLabel } from "../../ui/splitLabels";
import { SheetHead } from "../cards/SheetHead";
import { copyImage, downloadImage, renderStatement } from "./snapshot";
import { partCheck, settlesOf } from "./settle";
import { runningBalances } from "./running";
import { splitSettled, paidWords } from "./settledGroups";
import { biggestIn, lineFigure, peopleTotals } from "./totals";

interface Row {
  person: Person;
  lines: Line[];
}

interface Snap { blob: Blob; url: string; name: string; note?: string }

export function Splits({ initialPerson }: { initialPerson?: string } = {}) {
  const { store, rev, changed } = useLedger();
  const { show } = useToast();
  const wide = useWide();
  const [rows, setRows] = useState<Row[]>([]);
  // Nothing is shown until the first load, so the empty state never flashes over a list that is coming.
  const [loaded, setLoaded] = useState(false);
  const [sel, setSel] = useState<string | undefined>(initialPerson);
  const [base, setBase] = useState("PHP");
  const [accounts, setAccounts] = useState<Account[]>([]);
  // The settled people are tucked away until asked for, or after settling someone up here.
  const [showSettled, setShowSettled] = useState(false);
  const [snap, setSnap] = useState<Snap>();

  useEffect(() => {
    let stale = false;
    (async () => {
      const [people, rules, entries, settings, accts] = await Promise.all([list(store, "people"), list(store, "rules") as Promise<Rule[]>, loadAllEntries(store), getSettings(store), list(store, "accounts")]);
      if (stale) return;
      const items = ledgerItems(entries, rules, "0000-01-01", today());
      setRows(people.map((person) => ({ person, lines: personLines(person.id, items) })).filter((r) => r.lines.length));
      setBase(settings.baseCurrency);
      setAccounts(accts.filter((a) => !isCard(a))); // settling up never goes to a card
      setLoaded(true);
    })();
    return () => { stale = true; };
  }, [store, rev]);

  useEffect(() => () => { if (snap) URL.revokeObjectURL(snap.url); }, [snap]);

  async function makeSnapshot(r: Row) {
    const s = statementOf(r.lines, { settledOnly: true });
    const blob = await renderStatement({ name: r.person.name, asOf: today(), earlier: nonZero(s.earlier), lines: s.lines, net: nonZero(s.net) });
    setSnap({ blob, url: URL.createObjectURL(blob), name: r.person.name });
  }

  // All of it: one settlement per currency, bringing each to zero. Part of it (one currency open): the typed amount.
  async function record(r: Row, acct: string, partMinor?: number) {
    const made: { month: string; id: string }[] = [];
    const said: string[] = [];
    let theyPaid = true;
    for (const [cur, amt] of nonZero(sumBy(r.lines))) {
      theyPaid = amt > 0;
      said.push(formatMinor(partMinor ?? Math.abs(amt), cur));
      const settles = settlesOf(r.lines, cur, amt, partMinor);
      const e = await addEntry(store, {
        kind: "settlement",
        date: today(),
        amount: partMinor ?? Math.abs(amt),
        currency: cur,
        category: "Settlement",
        note: amt > 0 ? `${r.person.name} paid you` : `You paid ${r.person.name}`,
        personId: r.person.id,
        direction: amt > 0 ? "in" : "out",
        accountId: acct || accounts[0]?.id,
        ...(settles ? { settles } : {}),
      });
      made.push({ month: e.date.slice(0, 7), id: e.id });
    }
    setShowSettled(true);
    if (!wide) setSel(undefined);
    changed();
    // Undo takes the settlement entries back out (the same tombstone as Delete).
    show({ message: `Recorded: ${theyPaid ? `${r.person.name} paid` : `You paid ${r.person.name}`} ${said.join(" and ")}`, undo: async () => { for (const m of made) await deleteEntry(store, m.month, m.id); }, failed: UNDO_FAILED.settle });
  }

  // People with a balance, the biggest (in the base currency, nothing converted) first.
  const { open, settled } = useMemo(() => {
    const split = splitSettled(rows);
    return { open: biggestIn(split.open, base), settled: split.settled };
  }, [rows, base]);
  // Wide screens always have someone on the right; a phone opens a sheet only when asked.
  const current = rows.find((r) => r.person.id === sel) ?? (wide ? open[0] ?? settled[0] : undefined);
  const settledShown = showSettled || open.length === 0 || (!!current && settled.some((r) => r.person.id === current.person.id));
  const totals = peopleTotals(open.map((r) => r.lines), base);

  const personRow = (r: Row) => {
    const net = nonZero(sumBy(r.lines));
    const same = net.every(([, a]) => a > 0) || net.every(([, a]) => a < 0);
    const words = (a: number) => (a > 0 ? "owes you" : "you owe");
    return (
      <button type="button" key={r.person.id} className={wide && r.person.id === current?.person.id ? "li personrow sel" : "li personrow"} aria-current={wide && r.person.id === current?.person.id ? "true" : undefined} onClick={() => setSel(r.person.id)}>
        <span className="li-main personname">{r.person.name}</span>
        {same && <span className="personway">{words(net[0]![1])}</span>}
        <span className="personfigs">
          {net.map(([c, a]) => <span key={c} className={a > 0 ? "pos" : ""}>{!same && <small>{words(a)} </small>}{formatMinor(Math.abs(a), c)}</span>)}
        </span>
        <span className="li-chev" aria-hidden="true"><NextIcon /></span>
      </button>
    );
  };

  const settledRow = (r: Row) => {
    // What the last day's payments were, each currency by itself.
    const paid = r.lines.filter((l) => l.settlement);
    const last = paid[paid.length - 1];
    const same = last ? paid.filter((l) => l.date === last.date && l.amount < 0 === last.amount < 0) : [];
    const sub = last ? `${last.amount < 0 ? "Paid you" : "You paid"} ${paidWords(same)} ${last.date === today() ? "today" : `on ${labelShort(last.date)}`}` : undefined;
    return (
      <button type="button" key={r.person.id} className={wide && r.person.id === current?.person.id ? "li settledrow sel" : "li settledrow"} onClick={() => setSel(r.person.id)}>
        <span className="li-main"><span className="li-title">{r.person.name}</span>{sub && <span className="li-sub">{sub}</span>}</span>
        <span className="li-chev" aria-hidden="true"><NextIcon /></span>
      </button>
    );
  };

  const listing = !rows.length ? (
    <>
      <p className="emptyhead">No one owes anyone</p>
      <p className="emptyline2">Split an expense and it shows up here.</p>
    </>
  ) : (
    <>
      {totals.big ? (
        <div className={totals.big.amount > 0 ? "hero pos" : "hero"}>
          <BigAmount minor={Math.abs(totals.big.amount)} currency={totals.big.currency} />
          <em>{totals.big.amount > 0 ? "owed to you" : "you owe"}</em>
        </div>
      ) : (
        <p className="hero word">All settled</p>
      )}
      {totals.lines.map((t) => (
        <p key={`${t.currency}${t.amount > 0}`} className={t.amount > 0 ? "totalline pos" : "totalline"}>
          {t.amount > 0 ? <><b>{formatMinor(t.amount, t.currency)}</b> owed to you</> : <>You owe <b>{formatMinor(-t.amount, t.currency)}</b></>}
        </p>
      ))}
      <div className="peoplelist">{open.map(personRow)}</div>
      {settled.length > 0 && (
        <>
          <h2 className="v3h"><span className="t">Settled up</span>{open.length > 0 && <button type="button" className="sheetlink" aria-expanded={settledShown} onClick={() => { if (settledShown) setSel(undefined); setShowSettled(!settledShown); }}>{settledShown ? "Hide" : `Show ${settled.length}`}</button>}</h2>
          {settledShown && settled.map(settledRow)}
        </>
      )}
    </>
  );

  const detail = current && (
    <PersonDetail key={current.person.id} row={current} accounts={accounts} wide={wide} onSnapshot={() => void makeSnapshot(current)} onRecord={(acct, part) => void record(current, acct, part)} />
  );

  const snapshot = snap && (
    <Sheet onClose={() => setSnap(undefined)}>
      <SheetHead title="Snapshot" action="Done" onAction={() => setSnap(undefined)} />
      <img className="snap" src={snap.url} alt={`Statement for ${snap.name}`} />
      {snap.note && <p className="v3note" role="status">{snap.note}</p>}
      <div className="pairbtns">
        <button type="button" className="btn ghost" onClick={() => downloadImage(snap.blob, `ledger-${snap.name.toLowerCase().replace(/\W+/g, "-")}.png`)}>Save picture</button>
        <button type="button" className="btn" onClick={async () => setSnap({ ...snap, note: (await copyImage(snap.blob)) ? "Copied" : "Copy not supported here, use Save picture" })}>Copy picture</button>
      </div>
    </Sheet>
  );

  return (
    <>
      {!wide && <ScreenHeader title="People" />}
      {wide && <SyncBanner />}
      <section className="body people-page">
        {loaded && (wide ? (
          <div className="twocol">
            <div><div className="panetitle"><h1>People</h1></div>{listing}</div>
            <div>{detail}</div>
          </div>
        ) : listing)}
      </section>
      {!wide && detail && !snap && <Sheet onClose={() => setSel(undefined)}>{detail}</Sheet>}
      {snapshot}
    </>
  );
}

/** One person: the balance, what makes it up, and settling up (all of it, or part). */
function PersonDetail({ row, accounts, wide, onSnapshot, onRecord }: {
  row: Row; accounts: Account[]; wide: boolean; onSnapshot: () => void; onRecord: (accountId: string, partMinor?: number) => void;
}) {
  const { readOnly } = useSync();
  const [acct, setAcct] = useState("");
  const [howMuch, setHowMuch] = useState<"All of it" | "Part of it">("All of it");
  const [part, setPart] = useState("");
  const { person, lines } = row;
  const name = person.name;
  // Folds only at a fully settled point, so after a part payment the unpaid lines stay in view.
  const st = statementOf(lines, { settledOnly: true });
  const open = nonZero(sumBy(lines));
  const [cur, bal] = open[0] ?? [undefined, 0];
  // Part of it is offered when one currency is open; otherwise All of it per currency.
  const canPart = open.length === 1;
  const partly = canPart && howMuch === "Part of it";
  const typed = cur ? parseMinor(part, cur) : null;
  const check = partly ? partCheck(bal, part.trim() ? typed : null, cur!, name) : undefined;
  const ok = !partly || (!!check && "remaining" in check);
  const owing = (c: string) => (open.find(([x]) => x === c)?.[1] ?? bal) < 0;
  const signed = (l: Line) => lineFigure(l.amount, l.currency, owing(l.currency));
  // The balance after each line, in its own currency.
  const running = runningBalances(st);
  const balanceWords = (n: number, c: string) => (n > 0 ? `owes ${formatMinor(n, c)}` : n < 0 ? `you owe ${formatMinor(-n, c)}` : "settled up");

  const sub = (l: Line) => {
    const day = labelShort(l.date);
    if (l.settlement || l.total === undefined) return day;
    if (l.amount < 0) return `${day}, ${name} paid ${formatMinor(l.total, l.currency)}`;
    return `${day}, ${l.mode ? `${modeLabel(l.mode).toLowerCase()}${l.mode === "half" || l.mode === "custom" ? " split" : ""}` : "split"} of ${formatMinor(l.total, l.currency)}`;
  };

  return (
    <div className={wide ? "person-pane" : "person-sheet"}>
      <div className="sheethead">
        <h3>{name}</h3>
        <button type="button" className="btn ghost" onClick={onSnapshot}>Snapshot</button>
      </div>
      {open.length === 0 ? (
        <p className="v3note">Settled up</p>
      ) : wide && open.length === 1 ? (
        <div className={bal > 0 ? "hero pos" : "hero"}><BigAmount minor={Math.abs(bal)} currency={cur!} /><em>{bal > 0 ? "owed to you" : "you owe"}</em></div>
      ) : (
        <div className="personsum">
          <span>{open.every(([, a]) => a > 0) ? `${name} owes you` : open.every(([, a]) => a < 0) ? `You owe ${name}` : "Balance"}</span>
          <span className="figs">{open.map(([c, a]) => <b key={c} className={a > 0 ? "pos" : ""}>{a < 0 && open.some(([, v]) => v > 0) ? "\u2212" : ""}{formatMinor(Math.abs(a), c)}</b>)}</span>
        </div>
      )}
      {nonZero(st.earlier).map(([c, a]) => (
        <div key={c} className="li"><span className="li-main">Earlier balance</span><span className="li-value">{lineFigure(a, c, owing(c))}</span></div>
      ))}
      {st.lines.length === 0 && !nonZero(st.earlier).length && <p className="v3note">Nothing since last settled</p>}
      {st.lines.map((l, i) => (
        <div key={l.id} className="li">
          <span className="li-main">
            <span className="li-title">{l.settlement ? (l.amount < 0 ? `${name} paid you` : `You paid ${name}`) : l.label}</span>
            <span className="li-sub">{sub(l)}</span>
          </span>
          <span className="li-value">{signed(l)}<small>{balanceWords(running[i]!, l.currency)}</small></span>
        </div>
      ))}
      {cur && (
        <fieldset className="plain v3form settle" disabled={readOnly}>
          {canPart && <div className="v3seg"><Segmented label="How much" value={howMuch} options={["All of it", "Part of it"] as const} onChange={setHowMuch} /></div>}
          {partly && <label className="field"><b>{bal > 0 ? `${name} paid` : "You paid"}</b><MoneyInput aria-label={bal > 0 ? `${name} paid` : "You paid"} value={part} onChange={setPart} currency={cur} /></label>}
          {accounts.length > 0 && (
            <label className="field"><b>{bal > 0 ? "Paid into" : "Paid from"}</b>
              <select value={acct} onChange={(e) => setAcct(e.target.value)}><option value="">{accounts[0]!.name}</option>{accounts.slice(1).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          )}
          {partly && <div className="partsay" aria-live="polite">{part.trim() && check ? ("error" in check ? <p className="err">{check.error}</p> : <p>{check.line}</p>) : null}</div>}
          <button type="button" className="btn wide" disabled={!ok} onClick={() => onRecord(acct, partly && typed ? typed : undefined)}>
            {partly ? (typed && ok ? `Record ${formatMinor(typed, cur)}` : "Record") : open.length === 1 ? `Record ${formatMinor(Math.abs(bal), cur)}` : open.length === 2 ? "Record both" : "Record all"}
          </button>
        </fieldset>
      )}
    </div>
  );
}
