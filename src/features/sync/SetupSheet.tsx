import { useState } from "react";
import { dateWord, PickDate } from "../add/parts";
import { PrevIcon } from "../../ui/icons";
import { GitHubApi, GitHubError } from "../../sync/github";
import type { SyncConfig } from "../../sync/config";
import { Sheet } from "../../ui/Sheet";
import { useSync } from "../../ui/Sync";
import { thisDevice } from "../../ui/SyncBanner";

const why = (e: unknown) =>
  e instanceof GitHubError
    ? e.kind === "auth" ? "GitHub did not accept that token"
    : e.kind === "notfound" ? "Repo or branch not found. Check the username and repo name"
    : e.kind === "forbidden" ? "The token cannot read that repo. Give it Contents read and write on that repo only"
    : e.kind === "network" ? "Cannot reach GitHub. Check your connection"
    : e.kind === "rate" ? "GitHub rate limit reached. Try again in a minute"
    : e.message
    : "Could not connect";

/** First run on each device, and replacing an expiring token. */
export function SetupSheet({ onClose }: { onClose: () => void }) {
  const { config, connect } = useSync();
  const [owner, setOwner] = useState(config?.owner ?? "");
  const [repo, setRepo] = useState(config?.repo ?? "");
  const [token, setToken] = useState("");
  const [expires, setExpires] = useState(config?.tokenExpires ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function verify() {
    setError("");
    const c: SyncConfig = { owner: owner.trim(), repo: repo.trim(), token: token.trim(), tokenExpires: expires || undefined };
    if (!c.owner || !c.repo || !c.token) return setError("Fill in all three fields");
    setBusy(true);
    try {
      await new GitHubApi(c).getHead(); // can the token read this repo?
      if (!connect(c)) return setError("This browser will not store the token. Allow site data and try again");
      onClose();
    } catch (e) {
      setError(why(e));
    } finally {
      setBusy(false);
    }
  }

  const device = thisDevice();
  const title = config ? "Replace token" : "Connect GitHub";
  return (
    <Sheet onClose={onClose}>
      <div className="setup">
        <div className="setup-head">
          <button type="button" className="backbtn" aria-label="Back" onClick={onClose}><PrevIcon /></button>
          <h3>{title}</h3>
        </div>
        <p className="mute">Once per {device === "phone" ? "device" : "computer"}. It stays in this browser.</p>
        <form onSubmit={(e) => { e.preventDefault(); void verify(); }}>
          <label className="setf"><span className="m">GitHub username</span><input className="text" autoComplete="off" autoCapitalize="none" value={owner} onChange={(e) => setOwner(e.target.value)} /></label>
          <label className="setf"><span className="m">Data repo</span><input className="text" autoComplete="off" autoCapitalize="none" spellCheck={false} value={repo} onChange={(e) => setRepo(e.target.value)} /></label>
          <label className="setf"><span className="m">Token</span><input className="text" type="password" autoComplete="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} /></label>
          <div className="setf"><span className="m">Token expires</span><PickDate label="Token expires" value={expires} onChange={setExpires} shown={expires ? dateWord(expires) : "Pick a date"} optional /></div>

          <div className="setmsg warn">Anyone who can use this browser could use the token. Make one for the data repo only, with an expiry date.</div>

          <details>
            <summary>How to create the token</summary>
            <ol className="steps">
              <li>On github.com open Settings, Developer settings, Personal access tokens, Fine-grained tokens, then Generate new token.</li>
              <li>Resource owner: you. Expiration: a date within one year.</li>
              <li>Repository access: Only select repositories. Choose the data repo only.</li>
              <li>Permissions: Contents, Read and write. Nothing else.</li>
              <li>Generate, copy it once, and paste it above. Enter the same expiry date here.</li>
            </ol>
          </details>

          {error && <p className="err" role="alert">{error}</p>}
          <button type="submit" className="sbtn fill big" disabled={busy}>{busy ? "Checking" : "Connect"}</button>
        </form>
      </div>
    </Sheet>
  );
}
