import { addMonths, labelMonth, monthStart, today } from "../../data/dates";
import { useNav } from "../../ui/nav";
import { ScreenHeader } from "../../ui/ScreenHeader";
import { useWide } from "../../ui/useWide";
import { CardsScreen } from "../cards/CardsScreen";
import { MoneyLeft } from "../comingUp/MoneyLeft";
import { useMoney } from "../comingUp/useMoney";
import { Dashboard } from "../dashboard/Dashboard";
import { MonthEnd } from "../forecast/MonthEnd";
import { Months } from "../forecast/Months";
import { Salary } from "../forecast/Salary";
import { Stepper } from "./Stepper";

/** Overview and what its lines open: "money" (Money left), "end" (month end), "months", "salary". */
export function OverviewScreen() {
  const { screen } = useNav();
  const sub = screen.sub;
  if (sub === "cards" || sub === "card" || sub === "plans") return <CardsScreen />;
  if (sub === "money" || sub === "coming" || sub === "end" || sub === "months" || sub === "salary") return <Ahead sub={sub === "coming" ? "money" : sub} />;
  return <Dashboard />;
}

const monthWord = (m: string) => `${labelMonth(m).slice(0, 3)} ${m.slice(0, 4)}`;

/** Money left and month end. Computers show two side by side. */
function Ahead({ sub }: { sub: "money" | "end" | "months" | "salary" }) {
  const { screen, update } = useNav();
  const wide = useWide();
  const d = useMoney();
  const first = monthStart(today());
  const month = screen.date ?? first;
  const i = d?.fc.months.findIndex((m) => m.month === month) ?? 0;
  const pick = (m: string) => update({ date: m });
  const stepper = (
    <Stepper unit="month" text={monthWord(month)} onPrev={i > 0 ? () => pick(addMonths(month, -1)) : undefined} onNext={i < 11 ? () => pick(addMonths(month, 1)) : undefined} />
  );
  const end = d && <MonthEnd d={d} month={month} onMonth={pick} wide={wide} />;
  const title = { money: "Money left", end: "End of", months: "All 12 months", salary: "Salary" }[sub];

  if (wide) {
    const column = (head: string, body: React.ReactNode, extra?: React.ReactNode) => <div className="ov-col"><div className="ov-colhead"><h2>{head}</h2>{extra}</div>{body}</div>;
    const endCol = column("End of", end, stepper);
    return (
      <>
        <ScreenHeader title={title} />
        <section className="body">
          <div className="tabfade ov-two">
            {sub === "money" ? <>{column("Money left", d && <MoneyLeft d={d} />)}{endCol}</>
              : <>{endCol}{sub === "salary" ? column("Salary", d && <Salary d={d} />) : column("All 12 months", d && <Months d={d} />)}</>}
          </div>
        </section>
      </>
    );
  }
  return (
    <>
      <ScreenHeader title={title}>{sub === "end" && stepper}</ScreenHeader>
      <section className="body">
        <div className="tabfade ov-ahead">
          {d && (sub === "money" ? <MoneyLeft d={d} /> : sub === "end" ? end : sub === "months" ? <Months d={d} /> : <Salary d={d} />)}
        </div>
      </section>
    </>
  );
}
