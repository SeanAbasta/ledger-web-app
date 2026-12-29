import { useEffect, useState } from "react";
import { accountBalances, type Balances } from "../../data/accounts";
import { getSettings, list, listAll } from "../../data/collections";
import { cardBreakdown, cardStatus, type CardBreakdown, type CardStatus } from "../../data/cards";
import { today } from "../../data/dates";
import { activeSalaryRule } from "../../data/income";
import { planList, type PlanList } from "../../data/plans";
import type { LedgerItem } from "../../data/rules";
import { isCard, type Account, type Defaults } from "../../data/schema";
import { loadTripsFile } from "../../data/trips";
import { tripReminders, type TripReminder } from "../../data/tripReminders";
import { orphans, type Orphans } from "../../data/usage";
import { itemsToDate, loadWorld } from "../../data/world";
import { cardColor, type CardColor } from "../../ui/cardColor";
import { useLedger } from "../../ui/Ledger";

export interface CardInfo { card: Account; st: CardStatus; bd: CardBreakdown; color: CardColor }

export interface CardsData {
  base: string;
  cards: CardInfo[];
  banks: Account[];
  accounts: Account[];
  balances: Balances;
  /** Everything up to today, for Reconcile. */
  items: LedgerItem[];
  plans: PlanList;
  salaryAccount?: string;
  defaults?: Defaults;
  orphans: Orphans;
  allAccounts: Account[];
  reminders: TripReminder[];
}

/** Today's numbers for the card and account screens, from the same functions as before. */
export function useCardsData(): CardsData | undefined {
  const { store, rev } = useLedger();
  const [data, setData] = useState<CardsData>();
  useEffect(() => {
    let stale = false;
    (async () => {
      const t = today();
      const [settings, rules, world, allAccounts, tripFile] = await Promise.all([
        getSettings(store), list(store, "rules"), loadWorld(store), listAll(store, "accounts"), loadTripsFile(store),
      ]);
      if (stale) return;
      const base = settings.baseCurrency;
      const items = itemsToDate(world, t);
      setData({
        base,
        cards: world.accounts.filter(isCard).map((card) => ({ card, st: cardStatus(card, items, world.rules, t), bd: cardBreakdown(card, items, t), color: cardColor(card, world.accounts) })),
        banks: world.accounts.filter((a) => !isCard(a)),
        accounts: world.accounts,
        balances: accountBalances(world.accounts, items, base),
        items,
        plans: planList(rules, t, base),
        salaryAccount: activeSalaryRule(world.rules, t)?.accountId,
        defaults: settings.defaults,
        orphans: orphans(world.entries, world.rules, allAccounts),
        allAccounts,
        reminders: tripReminders(tripFile.trips, tripFile.tripItems, base, t),
      });
    })();
    return () => { stale = true; };
  }, [store, rev]);
  return data;
}
