import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  Layers,
  Wallet,
  ChartNoAxesCombined,
} from "lucide-react";
import type { Workspace } from "@/server/subscriptions";
import type { Subscription } from "@/lib/model";
import { formatDate, money } from "@/lib/format";
import { Badge, Empty, PanelHeader, VendorLogo } from "./common";
import { Charts } from "./charts";
import { ActivityList } from "./workspace-pages";

export function Dashboard({ data, view }: { data: Workspace; view: (s: Subscription) => void }) {
  const { monthly, annual, active, renewals, activeChange, change } = data.overview;
  const metrics = [
    { title: "Active subscriptions", value: active, icon: Layers, delta: activeChange, color: "indigo" },
    { title: "Monthly spend", value: money(monthly), icon: Wallet, delta: change, color: "blue" },
    {
      title: "Annual spend",
      value: money(annual),
      icon: ChartNoAxesCombined,
      delta: change,
      color: "teal",
    },
    {
      title: "Upcoming renewals",
      value: renewals.upcoming.length,
      icon: CalendarClock,
      delta: null,
      color: "orange",
    },
  ];
  return (
    <div className="dashboard">
      <div className="metrics">
        {metrics.map(({ title, value, icon: Icon, delta, color }, i) => {
          const Arrow = (delta ?? 0) < 0 ? ArrowDownRight : ArrowUpRight;
          return (
            <section className={"panel metric " + color} key={title}>
              <div className="metric-title">
                <span>
                  <Icon size={19} />
                </span>
                {title}
              </div>
              <strong>{value}</strong>
              <div className="metric-note">
                {i === 3 ? (
                  "Next 30 days"
                ) : delta === null ? (
                  "No prior spend"
                ) : (
                  <>
                    <b className={delta === 0 ? "neutral" : ""}>
                      {delta !== 0 && <Arrow size={14} strokeWidth={2.5} />}
                      {i === 0 ? Math.abs(delta) : Math.abs(delta).toFixed(1) + "%"}
                    </b>{" "}
                    vs last month
                  </>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <Charts overview={data.overview} />
      <div className="updates-grid">
        <section className="panel">
          <PanelHeader title="Upcoming renewals" href="/renewals" />
          {renewals.upcoming.length ? (
            <div className="table-scroll">
              <table className="renewals-preview">
                <thead>
                  <tr>
                    <th>Subscription</th>
                    <th>Renewal date</th>
                    <th>Amount</th>
                    <th>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {renewals.upcoming.slice(0, 5).map((s) => (
                    <tr key={s.id} onClick={() => view(s)}>
                      <td>
                        <button
                          className="item-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            view(s);
                          }}
                        >
                          <VendorLogo name={s.name} />
                          {s.name}
                        </button>
                      </td>
                      <td>{formatDate(s.renewalDate)}</td>
                      <td className="charge">{money(s.amount, s.currency, true)}</td>
                      <td>
                        <Badge value={s.decision} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No renewals in the next 30 days</Empty>
          )}
        </section>
        <section className="panel">
          <PanelHeader title="Recent activity" href="/activity" />
          <ActivityList data={data} compact />
        </section>
      </div>
    </div>
  );
}
