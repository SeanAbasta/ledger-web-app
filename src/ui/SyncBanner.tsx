import { useSync } from "./Sync";
import { useShell } from "./shell";

/** "phone" or "computer", for every sync text. */
export const thisDevice = (): "phone" | "computer" =>
  typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches ? "computer" : "phone";

/** Whether the message at the top has its own "Sync now" (the other troubles offer something else). */
export const bannerSyncs = (trouble: string | undefined): boolean => !!trouble && !["token", "access", "download"].includes(trouble);

const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();

interface Act { label: string; run?: () => void; fill?: boolean; waiting?: boolean }

/**
 * The message at the top of every screen while this device is out of step with GitHub. It stays until a
 * sync works, also after "Edit anyway". The offline states share one height, so nothing jumps.
 */
export function SyncBanner() {
  const { status, editing, editOffline, engine } = useSync();
  const { openSetup } = useShell();
  const { trouble, trying, triedAt, retryAt } = status;
  if (!trouble) return null;

  const device = thisDevice();
  const again = (label: string): Act => ({ label: trying ? "Syncing" : label, fill: !trying, waiting: trying, run: () => void engine.open() });
  const kept = `New entries stay on this ${device} for now.`;
  let title: string;
  let body: string;
  let acts: Act[];
  if (trouble === "offline") {
    const anyway: Act[] = editing ? [] : [{ label: "Edit anyway", run: editOffline }];
    acts = [again("Sync now"), ...anyway];
    [title, body] = trying ? ["Trying to sync", "This can take up to 15 seconds."]
      : editing ? ["Editing while offline", `Changes stay on this ${device} until you sync.`]
      : triedAt ? ["Still can't connect", `Tried at ${clock(triedAt)}. Your entries are safe here.`]
      : ["You're offline", "You can look, but not change anything."];
  } else if (trouble === "token") {
    [title, body, acts] = ["Your GitHub token expired", kept, [{ label: "Replace token", fill: true, run: openSetup }]];
  } else if (trouble === "access") {
    [title, body, acts] = ["Can't open your data repo", kept, [again("Try again"), { label: "Replace token", run: openSetup }]];
  } else if (trouble === "paused") {
    [title, body, acts] = ["Sync is paused", retryAt ? `It tries again at ${clock(retryAt)}.` : "It tries again soon.", [again("Sync now")]];
  } else if (trouble === "download") {
    [title, body, acts] = ["The download had an error", `Nothing on this ${device} changed.`, [again("Download again")]];
  } else {
    // The reason is kept on the Sync page in Settings.
    [title, body, acts] = ["Sync didn't work", "Your entries are safe here.", [again("Sync now")]];
  }
  return (
    <div className="syncbanner" role="status">
      <div className="syncbanner-text">
        <b>{trying && <i className="syncbanner-spin" aria-hidden="true" />}{title}</b>
        <span>{body}</span>
      </div>
      <div className="syncbanner-acts">
        {acts.map((a, i) => (
          <button key={i} type="button" className={`syncbanner-btn${a.fill ? " fill" : ""}${a.waiting ? " waiting" : ""}`} disabled={a.waiting} onClick={a.run}>{a.label}</button>
        ))}
      </div>
    </div>
  );
}
