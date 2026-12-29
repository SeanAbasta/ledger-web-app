import { useEffect, useState } from "react";
import { useLedger } from "../../ui/Ledger";
import { loadMoney, type MoneyData } from "./loadMoney";

export function useMoney(): MoneyData | undefined {
  const { store, rev } = useLedger();
  const [data, setData] = useState<MoneyData>();
  useEffect(() => {
    let stale = false;
    void loadMoney(store).then((d) => { if (!stale) setData(d); });
    return () => { stale = true; };
  }, [store, rev]);
  return data;
}
