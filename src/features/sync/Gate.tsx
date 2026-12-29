import { useEffect, useRef } from "react";
import { NextIcon } from "../../ui/icons";
import { useSync } from "../../ui/Sync";
import { thisDevice } from "../../ui/SyncBanner";
import { useToast } from "../../ui/Toast";
import { blockOthers } from "../../ui/blockOthers";

/**
 * Covers the app while it opens (or while this device is being replaced) and until a conflict is
 * settled. A try started from the message at the top does not cover anything.
 * It also says "Synced." once a sync works after being offline.
 */
export function Gate() {
  const { engine, status, editing } = useSync();
  const toast = useToast();
  const wasOffline = useRef<{ edited: boolean } | undefined>(undefined);

  useEffect(() => {
    if (status.trouble === "offline") wasOffline.current = { edited: editing };
    else if (status.state === "synced" && wasOffline.current) {
      toast.show({ message: wasOffline.current.edited ? "Synced." : "Synced. You can edit again." });
      wasOffline.current = undefined;
    }
  }, [status, editing, toast]);

  const blocking = status.cover && (status.state === "checking" || status.state === "syncing") ? "cover" : status.state === "conflict" ? "conflict" : undefined;
  // Nothing behind the cover or the question can be used, and focus moves onto it.
  const over = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = over.current;
    if (!blocking || !node) return;
    const had = document.activeElement;
    const unblock = blockOthers(node);
    (node.querySelector<HTMLElement>(".sheet") ?? node).focus({ preventScroll: true });
    return () => {
      unblock();
      if (had instanceof HTMLElement && had !== document.body && had.isConnected) had.focus({ preventScroll: true });
    };
  }, [blocking]);

  if (blocking === "cover") {
    return (
      <div ref={over} tabIndex={-1} className="synccover" role="alertdialog" aria-modal="true" aria-label="Getting your latest entries">
        <p><i className="syncbanner-spin" aria-hidden="true" />Getting your latest entries</p>
      </div>
    );
  }

  if (blocking === "conflict") {
    const device = thisDevice();
    return (
      <div ref={over} className="scrim syncconflict" role="alertdialog" aria-modal="true" aria-labelledby="syncconflict-title">
        <div className="glasscard sheet" tabIndex={-1}>
          <h3 id="syncconflict-title">Your {device} and GitHub are different</h3>
          {/* The safe choice first. The choices themselves are unchanged from 2.1.5. */}
          <p className="mute">Nothing is lost. A copy is saved to Downloads first.</p>
          <button type="button" className="btn wide" onClick={() => void engine.resolve("merge")}>Combine both</button>
          <p className="mute hint">Recommended. The newest edit of each entry wins.</p>
          <button type="button" className="syncrow" onClick={() => void engine.resolve("local")}><span>Keep this {device}</span><NextIcon /></button>
          <button type="button" className="syncrow" onClick={() => void engine.resolve("remote")}><span>Keep GitHub</span><NextIcon /></button>
        </div>
      </div>
    );
  }
  return null;
}
