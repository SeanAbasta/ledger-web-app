// Drives the handoff and keeps the status the toolbar pill shows.
import type { Bundle } from "../data/bundle";
import type { LedgerStore } from "../data/db";
import { GitHubError } from "./github";
import { ChecksumError, check, push, resolve, sameAsRemote, verify, type Choice, type Ctx } from "./handoff";

export type SyncState = "unconfigured" | "checking" | "synced" | "syncing" | "needs-sync" | "offline" | "conflict" | "error";

/** Why this device is not in step with GitHub. It stays through further tries until one works. */
export type Trouble = "offline" | "token" | "access" | "download" | "paused" | "other";

export interface SyncStatus {
  state: SyncState;
  /** One plain line for the UI, when something needs saying. */
  message?: string;
  lastSynced?: string;
  /** When a rate-limited call will be retried (epoch ms). */
  retryAt?: number;
  /** Why the state is an error, when the screens must tell it apart: the token is bad or has expired. */
  reason?: "token";
  /** What the message at the top of every screen is about; unset when nothing needs saying. */
  trouble?: Trouble;
  /** A try asked for while in trouble is running. */
  trying?: boolean;
  /** When a try made while offline failed (epoch ms). */
  triedAt?: number;
  /** The screen stays covered: opening the app, or replacing this device's data. */
  cover?: boolean;
}

export interface EngineOptions {
  ctx: Ctx | null;
  saveBackup: (name: string, bundle: Bundle) => void;
  /** Called after a pull or a resolution replaced local data, so screens can reload. */
  onDataChanged?: () => void;
  debounceMs?: number;
  /** Returns a cancel function. Injectable for tests. */
  schedule?: (fn: () => void, ms: number) => () => void;
  now?: () => number;
}

const defaultSchedule = (fn: () => void, ms: number) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

export class SyncEngine {
  status: SyncStatus = { state: "unconfigured" };
  private ctx: Ctx | null;
  private listeners = new Set<(s: SyncStatus) => void>();
  private cancelTimer?: () => void;
  private queue: Promise<unknown> = Promise.resolve();
  private pending = false;
  private deletions: string[] = [];

  constructor(private store: LedgerStore, private o: EngineOptions) {
    this.ctx = o.ctx;
    if (!this.ctx) this.status = { state: "unconfigured", message: "Connect GitHub to sync" };
  }

  subscribe(fn: (s: SyncStatus) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** True while changes exist that are not safely on GitHub. Use for the beforeunload warning. */
  get hasUnsynced(): boolean {
    return this.pending;
  }

  /** Edits are allowed unless a conflict or a missing setup needs attention first. */
  get readOnly(): boolean {
    return this.status.state === "conflict" || this.status.state === "checking";
  }

  /** Show "checking" straight away on start-up, before the connection is ready, so nothing is edited early. */
  markChecking() {
    this.set({ state: "checking", cover: true });
  }

  setContext(ctx: Ctx | null) {
    this.ctx = ctx;
    if (!ctx) this.set({ state: "unconfigured", message: "Connect GitHub to sync" });
  }

  private set(s: SyncStatus) {
    const was = this.status;
    const next: SyncStatus = { ...s, lastSynced: s.lastSynced ?? was.lastSynced };
    // While something is running, what was wrong before still is: only the outcome clears it.
    if (s.state === "checking" || s.state === "syncing") {
      next.trouble ??= was.trouble;
      next.retryAt ??= was.retryAt;
      next.triedAt ??= was.triedAt;
      if (was.state === "checking" || was.state === "syncing") next.trying ??= was.trying;
      if (s.state === "checking" && was.state === "checking") next.cover ??= was.cover;
    }
    this.status = next;
    for (const l of this.listeners) l(this.status);
  }

  private run<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => undefined);
    return p;
  }

  private async refreshPending() {
    this.pending = (await this.store.dirtyPaths()).length > 0;
  }

  private async stamp(): Promise<string | undefined> {
    return this.store.getMeta<string>("lastSynced");
  }

  private fail(e: unknown) {
    const now = (this.o.now ?? Date.now)();
    const error = (message: string, trouble: Trouble, reason?: "token") => this.set({ state: "error", message, trouble, reason });
    if (e instanceof GitHubError) {
      if (e.kind === "network") {
        const was = this.status;
        return this.set({ state: "offline", message: "Offline", trouble: "offline", triedAt: was.trying ? now : was.trouble === "offline" ? was.triedAt : undefined });
      }
      if (e.kind === "rate") {
        // A full check, not a bare upload: it pulls, pushes or asks, whichever is right by then.
        this.schedule(Math.max((e.retryAt ?? 0) - now, 1000), () => void this.open());
        return this.set({ state: "needs-sync", message: "Sync paused, will retry", retryAt: e.retryAt, trouble: "paused" });
      }
      if (e.kind === "auth") return error("Token expired. Replace it in Settings", "token", "token");
      if (e.kind === "forbidden" || e.kind === "notfound") return error("No access to the data repo", "access");
      return error(e.message, "other");
    }
    if (e instanceof ChecksumError) return error("Download failed verification. Nothing was changed", "download");
    error(e instanceof Error ? e.message : "Sync failed", "other");
  }

  private conflict(message: string) {
    this.cancelTimer?.();
    this.set({ state: "conflict", message });
  }

  private schedule(ms: number, fn: () => void) {
    this.cancelTimer?.();
    this.cancelTimer = (this.o.schedule ?? defaultSchedule)(fn, ms);
  }

  /** On open (and when coming back online): check the remote before anything is edited. */
  open(): Promise<void> {
    return this.run(async () => {
      if (!this.ctx) return;
      this.set({ state: "checking", trying: !!this.status.trouble });
      try {
        const r = await check(this.store, this.ctx);
        await this.refreshPending();
        if (r === "conflict") return this.conflict("This device and GitHub both changed");
        if (r === "same") this.deletions = []; // what we sent arrived
        if (r === "pulled") this.o.onDataChanged?.();
        // Pending also covers an entry saved while the check was running.
        if (r === "needs-push" || this.pending) return await this.flushNow();
        this.set({ state: "synced", lastSynced: await this.stamp() });
      } catch (e) {
        await this.refreshPending();
        this.fail(e);
      }
    });
  }

  /** Call after every local write. Pushes shortly after the last edit. */
  changed() {
    this.pending = true;
    if (!this.ctx || this.status.state === "conflict") return;
    const { state, trouble } = this.status;
    if (trouble === "paused") return; // the retry is already booked, and it sends everything
    if (!trouble && state !== "checking") this.set({ state: "needs-sync" });
    this.schedule(this.o.debounceMs ?? 7000, () => void this.flush());
  }

  flush(): Promise<void> {
    return this.run(async () => {
      if (this.status.state !== "conflict") await this.flushNow();
    });
  }

  private async flushNow(): Promise<void> {
    if (!this.ctx) return;
    this.cancelTimer?.();
    this.set({ state: "syncing" });
    try {
      const r = await push(this.store, this.ctx, { deletions: this.deletions });
      if (r.status === "conflict" && !(await sameAsRemote(this.store, this.ctx))) {
        await this.refreshPending();
        return this.conflict("GitHub has newer changes");
      }
      if (r.status !== "noop") this.deletions = [];
      await this.refreshPending();
      if (this.pending) {
        this.set({ state: "needs-sync" });
        return this.schedule(this.o.debounceMs ?? 7000, () => void this.flush());
      }
      this.set({ state: "synced", lastSynced: await this.stamp() });
    } catch (e) {
      await this.refreshPending();
      this.fail(e);
    }
  }

  /**
   * The "Sync now" button: push anything pending, then re-read the remote and compare.
   * Only a true result means it is safe to close.
   */
  syncNow(): Promise<{ safeToClose: boolean }> {
    return this.run(async () => {
      if (!this.ctx) return { safeToClose: false };
      if (this.status.state === "conflict") return { safeToClose: false };
      await this.refreshPending();
      if (this.pending) await this.flushNow();
      if (this.status.state !== "synced") return { safeToClose: false };
      this.set({ state: "syncing" });
      try {
        const v = await verify(this.store, this.ctx);
        await this.refreshPending();
        if (v.ok) {
          this.set({ state: "synced", lastSynced: await this.stamp() });
          return { safeToClose: true };
        }
        this.set({ state: v.reason === "behind" ? "conflict" : "error", message: v.reason === "behind" ? "GitHub has newer changes" : "GitHub does not match this device. Try again" });
        return { safeToClose: false };
      } catch (e) {
        this.fail(e);
        return { safeToClose: false };
      }
    });
  }

  resolve(choice: Choice): Promise<void> {
    return this.run(async () => {
      if (!this.ctx) return;
      this.set({ state: "syncing", cover: true }); // nothing may be typed while this device is replaced
      try {
        const { deletions } = await resolve(this.store, this.ctx, choice, this.o.saveBackup);
        this.deletions = deletions;
        this.o.onDataChanged?.();
        await this.refreshPending();
        await this.flushNow();
      } catch (e) {
        await this.refreshPending();
        this.fail(e);
      }
    });
  }
}
