import { accountBalances } from "../../data/accounts";
import { owedSummary } from "../../data/balances";
import { cardStatus } from "../../data/cards";
import { listAll } from "../../data/collections";
import { comingUp } from "../../data/comingUp";
import { today } from "../../data/dates";
import type { LedgerStore } from "../../data/db";
import { forecast } from "../../data/forecast";
import { moneyLeft } from "../../data/moneyLeft";
import { isCard } from "../../data/schema";
import { itemsToDate, loadWorld } from "../../data/world";

/** Everything Overview's three lines, Money left and month end are read from, worked out once. */
export async function loadMoney(store: LedgerStore) {
  const world = await loadWorld(store);
  const t = today();
  const base = world.base;
  const items = itemsToDate(world, t);
  const balances = accountBalances(world.accounts, items, base);
  const owed = owedSummary(world.people, items, base);
  const cards = world.accounts.filter(isCard).map((card) => ({ card, cardId: card.id, st: cardStatus(card, items, world.rules, t) }));
  const soon = comingUp({ today: t, base, entries: world.entries, rules: world.rules, accounts: world.accounts });
  const money = moneyLeft({ bank: balances.totalBase, cards, soon, owed });
  const fc = forecast({ start: balances.totalBase, today: t, base, entries: world.entries, rules: world.rules, owed: owed.net, accounts: world.accounts });
  const allAccounts = await listAll(store, "accounts");
  return { world, today: t, base, items, balances, owed, cards, soon, money, fc, allAccounts };
}
export type MoneyData = Awaited<ReturnType<typeof loadMoney>>;
