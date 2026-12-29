// Typing during a try, a slow or missing connection, and an upload that times out.
import { beforeEach, describe, expect, it } from "vitest";
import { LedgerStore } from "../src/data/db";
import { addEntry, listMonth } from "../src/data/months";
import { SyncEngine, type SyncStatus } from "../src/sync/engine";
import { GitHubApi, GitHubError } from "../src/sync/github";
import type { Ctx } from "../src/sync/handoff";
import { FakeGitHub } from "./helpers/fakeGithub";

let gh: FakeGitHub;
let n = 0;
/** What the "connection" does to each request. */
type Line = "fine" | "slow" | "hang" | "lost-answer";
const exp = { kind: "expense" as const, currency: "PHP", category: "Food" };
const add = (store: LedgerStore, amount: number) => addEntry(store, { ...exp, date: "2026-10-01", amount });
const amounts = async (store: LedgerStore) => (await listMonth(store, "2026-10")).map((e) => e.amount).sort((a, b) => a - b);
const remoteAmounts = () => (JSON.parse(gh.files()["months/2026-10.json"]!).entries as { amount: number }[]).map((e) => e.amount).sort((a, b) => a - b);
const never = new Promise<Response>(() => {});

async function mk(name: string, token = "good") {
  const store = await LedgerStore.open(`safety-${name}-${n++}`);
  const line: { is: Line; on: RegExp } = { is: "fine", on: /./ };
  const flaky: typeof fetch = async (input, init) => {
    const what = `${init?.method} ${String(input)}`;
    const is = line.on.test(what) ? line.is : "fine";
    if (is === "hang") return never;
    if (is === "slow") await new Promise((r) => setTimeout(r, 5));
    const res = await gh.fetch(input, init);
    return is === "lost-answer" ? never : res; // GitHub did it, the answer never arrives
  };
  const ctx: Ctx = { api: new GitHubApi({ token, owner: "o", repo: "r", fetch: flaky, now: () => 1_000, timeoutMs: 60 }), device: name };
  const timers: { fn: () => void; ms: number }[] = [];
  const backups: string[] = [];
  let clock = 5_000;
  const e = new SyncEngine(store, {
    ctx, saveBackup: (b) => backups.push(b), now: () => clock++,
    schedule: (fn, ms) => { const t = { fn, ms }; timers.push(t); return () => { t.fn = () => {}; }; },
  });
  const seen: SyncStatus[] = [];
  e.subscribe((s) => seen.push(s));
  const save = async (amount: number) => { await add(store, amount); e.changed(); };
  return { store, e, line, timers, backups, seen, save };
}

/** Two devices in step, holding one entry of 1. */
async function pair() {
  const a = await mk("a");
  await add(a.store, 1);
  await a.e.open();
  const b = await mk("b");
  await b.e.open();
  return { a, b };
}

beforeEach(() => { gh = new FakeGitHub(); });

describe("an entry saved while a try is running", () => {
  it("is never wiped by the download: the two versions are shown", async () => {
    const { a, b } = await pair();
    await a.save(2);
    await a.e.flush();
    const headBefore = gh.head;
    let once = true;
    gh.before = async (_m, path) => {
      if (once && path.startsWith("/git/blobs/")) { once = false; await b.save(3); }
    };
    await b.e.open();
    expect(b.e.status.state).toBe("conflict");
    expect(await amounts(b.store)).toEqual([1, 3]);
    expect(gh.head).toBe(headBefore);
    await b.e.flush(); // the upload booked by that save must not overwrite GitHub either
    expect(gh.head).toBe(headBefore);
    expect(b.e.status.state).toBe("conflict");
    await b.e.resolve("merge");
    expect(await amounts(b.store)).toEqual([1, 2, 3]);
    expect(remoteAmounts()).toEqual([1, 2, 3]);
  });

  it("is uploaded when there was nothing to download", async () => {
    const { b } = await pair();
    let once = true;
    gh.before = async () => { if (once) { once = false; await b.save(4); } };
    await b.e.open();
    expect(b.e.status.state).toBe("synced");
    expect(remoteAmounts()).toEqual([1, 4]);
  });
});

describe("offline and slow", () => {
  it("offline then back", async () => {
    const { a, b } = await pair();
    await a.save(2);
    await a.e.flush();
    gh.offline = true;
    await b.e.open();
    expect(b.e.status).toMatchObject({ state: "offline", trouble: "offline" });
    expect(b.e.status.triedAt).toBeUndefined();
    gh.offline = false;
    await b.e.open();
    expect(b.e.status.state).toBe("synced");
    expect(b.e.status.trouble).toBeUndefined();
    expect(await amounts(b.store)).toEqual([1, 2]);
  });

  it("still offline: the failed try is timed, and the message never drops in between", async () => {
    const { b } = await pair();
    gh.offline = true;
    await b.e.open();
    b.seen.length = 0;
    await b.e.open();
    expect(b.e.status).toMatchObject({ state: "offline", trouble: "offline" });
    expect(b.e.status.triedAt).toBeGreaterThan(0);
    expect(b.seen.map((s) => [s.state, s.trouble, !!s.trying, !!s.cover])).toEqual([
      ["checking", "offline", true, false],
      ["offline", "offline", false, false],
    ]);
  });

  it("offline with changes waiting: kept, the message stays, and they upload once back", async () => {
    const { a } = await pair();
    gh.offline = true;
    await a.e.open();
    a.seen.length = 0;
    await a.save(5);
    await a.e.flush();
    expect(a.seen.every((s) => s.trouble === "offline")).toBe(true);
    expect(a.e.hasUnsynced).toBe(true);
    expect(await amounts(a.store)).toEqual([1, 5]);
    gh.offline = false;
    await a.e.open();
    expect(a.e.status.state).toBe("synced");
    expect(remoteAmounts()).toEqual([1, 5]);
  });

  it("slow then back: a try that runs out of time ends offline, the next one gets through", async () => {
    const { a, b } = await pair();
    await a.save(2);
    await a.e.flush();
    b.line.is = "hang";
    await b.e.open();
    expect(b.e.status.trouble).toBe("offline");
    expect(await amounts(b.store)).toEqual([1]);
    b.line.is = "slow";
    await b.e.open();
    expect(b.e.status.state).toBe("synced");
    expect(await amounts(b.store)).toEqual([1, 2]);
  });

  it("a request with no answer is given up as a network error", async () => {
    const api = new GitHubApi({ token: "good", owner: "o", repo: "r", fetch: () => never, timeoutMs: 20 });
    await expect(api.getHead()).rejects.toMatchObject({ kind: "network" });
    await expect(api.getHead()).rejects.toBeInstanceOf(GitHubError); // the queue is not stuck
  });
});

describe("both devices changed", () => {
  it("asks, and overwrites neither side", async () => {
    const { a, b } = await pair();
    await a.save(2);
    await a.e.flush();
    await add(b.store, 3);
    const headBefore = gh.head;
    await b.e.open();
    expect(b.e.status.state).toBe("conflict");
    expect(await amounts(b.store)).toEqual([1, 3]);
    expect(gh.head).toBe(headBefore);
    expect(b.backups).toEqual([]);
  });
});

describe("expired token", () => {
  it("says so, keeps taking entries and touches nothing", async () => {
    const a = await mk("a", "expired");
    await a.e.open();
    expect(a.e.status).toMatchObject({ state: "error", reason: "token", trouble: "token" });
    a.seen.length = 0;
    await a.save(9);
    expect(a.e.status.trouble).toBe("token");
    await a.e.flush();
    expect(a.seen.every((s) => s.trouble === "token")).toBe(true);
    expect(await amounts(a.store)).toEqual([9]);
    expect(await a.store.dirtyPaths()).not.toEqual([]);
  });
});

describe("time-out during an upload", () => {
  async function timedOut(line: Line) {
    const { a, b } = await pair();
    a.line.is = line;
    a.line.on = /PATCH/;
    await a.save(6);
    await a.e.flush();
    expect(a.e.status.trouble).toBe("offline");
    a.line.is = "fine";
    return { a, b };
  }

  it("that arrived is taken as synced, with no question", async () => {
    const { a } = await timedOut("lost-answer");
    const head = gh.head;
    await a.e.open();
    expect(a.e.status.state).toBe("synced");
    expect(gh.head).toBe(head);
    expect(await a.store.dirtyPaths()).toEqual([]);
    await a.save(7); // and the next save goes up as usual
    await a.e.flush();
    expect(a.e.status.state).toBe("synced");
    expect(remoteAmounts()).toEqual([1, 6, 7]);
  });

  it("that arrived is also recognized by a later upload", async () => {
    const { a } = await timedOut("lost-answer");
    await a.e.flush();
    expect(a.e.status.state).toBe("synced");
    expect(await a.store.dirtyPaths()).toEqual([]);
  });

  it("that never arrived is sent again", async () => {
    const { a } = await timedOut("hang");
    expect(remoteAmounts()).toEqual([1]);
    await a.e.open();
    expect(a.e.status.state).toBe("synced");
    expect(remoteAmounts()).toEqual([1, 6]);
  });

  it("followed by another entry shows the two versions, and both can be combined", async () => {
    const { a } = await timedOut("lost-answer");
    await add(a.store, 8);
    await a.e.open();
    expect(a.e.status.state).toBe("conflict");
    await a.e.resolve("merge");
    expect(await amounts(a.store)).toEqual([1, 6, 8]);
    expect(remoteAmounts()).toEqual([1, 6, 8]);
  });
});

describe("the full cover", () => {
  it("is for opening the app and for replacing this device, not for a try", async () => {
    const { a } = await pair();
    a.seen.length = 0;
    a.e.markChecking();
    await a.e.open();
    expect(a.seen.filter((s) => s.state === "checking").every((s) => s.cover)).toBe(true);
    a.seen.length = 0;
    await a.e.open();
    expect(a.seen.some((s) => s.cover)).toBe(false);
    a.seen.length = 0;
    await a.e.resolve("remote");
    expect(a.seen[0]).toMatchObject({ state: "syncing", cover: true });
  });
});
