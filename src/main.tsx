import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./ui/tokens.css";
// One file per area, so work on one screen never edits another's.
import "./ui/areas/add.css";
import "./ui/areas/ledger.css";
import "./ui/areas/overview.css";
import "./ui/areas/cards.css";
import "./ui/areas/people.css";
import "./ui/areas/travel.css";
import "./ui/areas/settings.css";
import "./ui/areas/sync.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline start after the first visit. Production only, so the dev server is never cached.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);
  });
}
