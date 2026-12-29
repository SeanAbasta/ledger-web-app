import { useEffect, useRef, useState } from "react";
import { useSync } from "../../ui/Sync";
import { thisDevice } from "../../ui/SyncBanner";
import { Ask } from "../settings/Ask";

/**
 * "Sync now" from Settings: push what is waiting, re-read GitHub, and say whether it is safe to close.
 * Offline or after an error it does the full check instead, which pulls, pushes or asks.
 */
export function SyncSheet({ onClose, onSetup }: { onClose: () => void; onSetup: () => void }) {
  const { engine, status, config } = useSync();
  const [safe, setSafe] = useState<boolean>();
  const started = useRef(false);

  async function run() {
    setSafe(undefined);
    if (engine.status.trouble) await engine.open();
    setSafe((await engine.syncNow()).safeToClose);
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run();
  }, []);

  if (!config) {
    return (
      <Ask title="Sync is off" cancel="Done" onClose={onClose}>
        <p>Your data stays on this {thisDevice()} only.</p>
        <button type="button" className="sbtn fill big" onClick={() => { onClose(); onSetup(); }}>Connect GitHub</button>
      </Ask>
    );
  }
  const title = safe === undefined ? "Syncing" : safe ? "Synced" : "Not safe to close yet";
  return (
    <Ask title={title} cancel="Done" onClose={onClose}>
      <p role="status">
        {safe === undefined ? "Checking GitHub. This can take a while on a slow connection."
          : safe ? `Your ${thisDevice()} and GitHub match. It is safe to close Ledger.`
          : status.message === "Offline" ? "GitHub could not be reached." : status.message ?? "Some changes are not on GitHub yet."}
      </p>
      {safe === false && status.reason === "token" && <button type="button" className="sbtn fill big" onClick={() => { onClose(); onSetup(); }}>Replace token</button>}
      {safe === false && <button type="button" className="sbtn big" onClick={() => void run()}>Try again</button>}
    </Ask>
  );
}
