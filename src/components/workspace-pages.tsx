import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { saveProfile } from "@/app/actions";
import { money, relativeTime } from "@/lib/format";
import { rates } from "@/lib/metrics";
import type { Profile } from "@/lib/model";
import type { Workspace } from "@/server/subscriptions";
import { Charts, colors } from "./charts";
import { Empty, PanelHeader } from "./common";
import { Input } from "./ui/input";
import { Button } from "./ui/button";

const activityIcons = { created: Plus, updated: Pencil, decision: Check, deleted: Trash2 };

export function ActivityList({ data, compact = false }: { data: Workspace; compact?: boolean }) {
  if (!data.activity.length) return <Empty>No changes yet</Empty>;
  return (
    <ol className={"activity-list" + (compact ? " compact" : "")}>
      {data.activity.slice(0, compact ? 5 : undefined).map((a) => {
        const Icon = activityIcons[a.action];
        return (
          <li key={a.id}>
            <span className={"activity-icon " + a.action}>
              <Icon size={16} strokeWidth={2.1} />
            </span>
            <div>
              <p>
                {a.action === "decision" ? (
                  <>
                    <strong>{a.name}</strong> marked as <strong>{a.decision}</strong>
                  </>
                ) : (
                  <>
                    {a.action === "created" ? "Added" : a.action === "updated" ? "Updated" : "Deleted"}{" "}
                    <strong>{a.name}</strong> subscription
                  </>
                )}
              </p>
              <small>
                {a.actor}
                <span>·</span>
                <time title={new Date(a.createdAt).toUTCString()} dateTime={a.createdAt}>
                  {relativeTime(a.createdAt, data.now)}
                </time>
              </small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function Departments({ data }: { data: Workspace }) {
  return (
    <section className="panel table-scroll">
      <table className="department-table">
        <thead>
          <tr>
            <th>Department</th>
            <th>Active subscriptions</th>
            <th>Monthly spend</th>
            <th>Annual spend</th>
            <th>Share</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data.overview.breakdown.map((d, index) => {
            const share = data.overview.monthly ? (d.amount / data.overview.monthly) * 100 : 0;
            return (
              <tr key={d.id}>
                <td>
                  <Link href={"/subscriptions?department=" + d.id} className="item-link">
                    <i style={{ background: colors[index % colors.length] }} />
                    {d.name}
                  </Link>
                </td>
                <td>{d.count}</td>
                <td>{money(d.amount, "USD", true)}</td>
                <td>{money(d.amount * 12, "USD", true)}</td>
                <td>{share.toFixed(1)}%</td>
                <td>
                  <Link
                    href={"/subscriptions?department=" + d.id}
                    className="text-primary flex items-center gap-2"
                  >
                    Subscriptions <ArrowRight size={15} />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function Reports({ data }: { data: Workspace }) {
  return (
    <div className="dashboard">
      <Charts overview={data.overview} />
      <section className="panel">
        <PanelHeader title="Recurring spend by month" />
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                <th>Active subscriptions</th>
                <th>Monthly spend</th>
                <th>Annualized spend</th>
              </tr>
            </thead>
            <tbody>
              {[...data.overview.history].reverse().map((row) => (
                <tr key={row.month}>
                  <td>
                    {row.month} {row.year}
                  </td>
                  <td>{row.active}</td>
                  <td>{money(row.amount, "USD", true)}</td>
                  <td>{money(row.amount * 12, "USD", true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="report-notes">
          <h3>How spending is calculated</h3>
          <p>
            Each month shows active costs at month end, or today for the current month. Quarterly and
            annual charges are divided by 3 and 12. Annual spend projects the monthly total over 12
            months.
          </p>
          <p>
            All estimates use fixed planning rates in USD per unit of currency.{" "}
            {Object.entries(rates)
              .map(([currency, rate]) => currency + " " + rate)
              .join(" · ")}
          </p>
        </div>
      </section>
    </div>
  );
}

export function SettingsPanel({ profile }: { profile: Profile }) {
  const [pending, setPending] = useState(false);
  return (
    <section className="panel max-w-2xl">
      <PanelHeader title="Workspace profile" />
      <form
        className="grid gap-5 p-6 pt-0"
        onSubmit={async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(e.currentTarget)) as Profile;
          setPending(true);
          try {
            const result = await saveProfile(values);
            if (result.error) toast.error(result.error);
            else toast.success("Settings saved");
          } catch {
            toast.error("Unable to save settings. Please try again.");
          } finally {
            setPending(false);
          }
        }}
      >
        <label className="field">
          Workspace name
          <Input required name="workspace" maxLength={80} defaultValue={profile.workspace} />
        </label>
        <label className="field">
          Full name
          <Input required name="fullName" maxLength={80} defaultValue={profile.fullName} />
        </label>
        <label className="field">
          Email address
          <Input required name="email" type="email" defaultValue={profile.email} />
        </label>
        <Button className="justify-self-start" disabled={pending}>
          {pending ? "Saving..." : "Save changes"}
        </Button>
      </form>
    </section>
  );
}
