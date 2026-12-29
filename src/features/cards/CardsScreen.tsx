import type { ReactNode } from "react";
import { today } from "../../data/dates";
import { useNav } from "../../ui/nav";
import { PrevIcon } from "../../ui/icons";
import { ScreenHeader } from "../../ui/ScreenHeader";
import { SyncBanner } from "../../ui/SyncBanner";
import { useWide } from "../../ui/useWide";
import { CardDetail } from "./CardDetail";
import { CardsList } from "./CardsList";
import { payOrder } from "./due";
import { PlansScreen } from "./PlansScreen";
import { useCardsData } from "./useCardsData";

/**
 * Cards and accounts (sub "cards"), one card (sub "card" + id) and plans (sub "plans"). On wide screens
 * the list stays on the left and the open card (or plan) is on the right.
 */
export function CardsScreen() {
  const { screen, go, update, back, canBack } = useNav();
  const wide = useWide();
  const data = useCardsData();
  const plans = screen.sub === "plans";
  const picked = screen.sub === "card" ? data?.cards.find((c) => c.card.id === screen.id) : undefined;
  const shown = picked ?? (wide && data ? payOrder(data.cards, today())[0] : undefined);
  const title = plans ? "Plans" : "Cards and accounts";

  // A column's own title on wide screens; the first column carries Back.
  const paneTitle = (text: string, onBack?: () => void) => (
    <div className="panetitle">
      {onBack && <button type="button" className="backbtn" aria-label="Back" onClick={onBack}><PrevIcon /></button>}
      <h1>{text}</h1>
    </div>
  );
  const detail = (frame: (title: string, children: ReactNode, onBack?: () => void) => ReactNode) => data && shown && (
    <CardDetail key={shown.card.id} data={data} info={shown} frame={frame}
      onOpenLedger={(date) => go({ tab: "Ledger", date })}
      onOpenCardSettings={(id) => go({ tab: "Settings", sub: "accounts", id })}
      onOpenTrip={(id) => go({ tab: "Travel", id })} />
  );
  const list = data && (
    <CardsList data={data} selected={wide ? shown?.card.id : undefined}
      onCard={(id) => (wide ? update({ sub: "card", id }) : go({ tab: "Overview", sub: "card", id }))}
      onPlans={() => go({ tab: "Overview", sub: "plans" })}
      onSettings={() => go({ tab: "Settings", sub: "accounts" })} />
  );

  if (wide) {
    return (
      <>
        <SyncBanner />
        <section className="body cards-page">
          {data && (plans ? (
            <PlansScreen data={data} wide header={paneTitle(title, canBack ? back : undefined)} />
          ) : (
            <div className="twocol">
              <div>{paneTitle(title, canBack ? back : undefined)}{list}</div>
              <div>{detail((t, children) => <>{paneTitle(t === "Reconcile" && shown ? `Reconcile ${shown.card.name}` : t)}{children}</>)}</div>
            </div>
          ))}
        </section>
      </>
    );
  }

  // One card (or its reconcile result) draws its own header.
  if (picked) return <>{detail((t, children, onBack) => <><ScreenHeader title={t} onBack={onBack} /><section className="body cards-page">{children}</section></>)}</>;
  return (
    <>
      <ScreenHeader title={title} />
      <section className="body cards-page">{data && (plans ? <PlansScreen data={data} wide={false} header={null} /> : list)}</section>
    </>
  );
}
