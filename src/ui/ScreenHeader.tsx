import { useEffect, useState, type ReactNode } from "react";
import { PrevIcon, SettingsIcon } from "./icons";
import { useNav } from "./nav";
import { useShell } from "./shell";
import { SyncBanner } from "./SyncBanner";

/** The gear: Settings, from every screen. The dot says something needs attention. */
export function Gear() {
  const { screen, go } = useNav();
  const { attention } = useShell();
  const on = screen.tab === "Settings";
  return (
    <button type="button" className={on ? "gear on" : "gear"} aria-label={attention ? "Settings, needs attention" : "Settings"} aria-current={on ? "page" : undefined}
      onClick={() => { if (!on) go({ tab: "Settings" }); }}>
      <SettingsIcon />{attention && <i className="gear-dot" aria-hidden="true" />}
    </button>
  );
}

/**
 * The top of every screen: back (when there is somewhere to go back to), the title, anything the screen
 * adds (`children`, before the gear), and the gear. The offline and sync message sits right under it.
 * `title` may be a control of its own (the Add tab's "Expense" menu); a string becomes the heading.
 */
/** False until the app's first page, which keeps the browser's own focus. */
let opened = false;

export function ScreenHeader({ title, onBack, noBack, children }: { title: ReactNode; onBack?: () => void; noBack?: boolean; children?: ReactNode }) {
  const nav = useNav();
  const back = onBack ?? (nav.canBack && !noBack ? nav.back : undefined);
  // The phone header draws its hairline only once the page has scrolled.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  // A page opened from a control that is now gone (a row, a link): focus moves into it, for the keyboard and VoiceOver.
  const name = typeof title === "string" ? title : "";
  useEffect(() => {
    if (opened && document.activeElement === document.body) document.getElementById("room")?.focus({ preventScroll: true });
    opened = true;
  }, [name]);
  return (
    <>
      <header className={scrolled ? "bar scrolled" : "bar"}>
        {back && <button type="button" className="backbtn" aria-label="Back" onClick={back}><PrevIcon /></button>}
        {typeof title === "string" ? <h1>{title}</h1> : title}
        <span className="baracts">{children}<span className="headgear"><Gear /></span></span>
      </header>
      <SyncBanner />
    </>
  );
}
