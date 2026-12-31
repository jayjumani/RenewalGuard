import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ellipsis,
  Eye,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type { Workspace } from "@/server/subscriptions";
import { decisions, statuses, type Subscription } from "@/lib/model";
import { matchesSearch } from "@/lib/metrics";
import { dueLabel, formatDate, money } from "@/lib/format";
import { Badge, Empty, Select, VendorLogo } from "./common";
import type { EditorState } from "./subscription-dialog";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

type Props = {
  data: Workspace;
  renewalsOnly: boolean;
  view: (item: Subscription) => void;
  open: (state: EditorState) => void;
};
type SortKey = "name" | "renewalDate";
export function SubscriptionTable({ data, renewalsOnly, view, open }: Props) {
  const params = useSearchParams();
  const [term, setTerm] = useState("");
  const [department, setDepartment] = useState(
    data.departments.find((d) => d.id === params.get("department"))?.id ?? "",
  );
  const [status, setStatus] = useState("");
  const [decision, setDecision] = useState("");
  const [period, setPeriod] = useState("upcoming");
  const [sort, setSort] = useState<SortKey>(renewalsOnly ? "renewalDate" : "name");
  const [asc, setAsc] = useState(true);
  const { renewals } = data.overview;
  const items = !renewalsOnly
    ? data.subscriptions
    : period === "upcoming"
      ? renewals.upcoming
      : period === "overdue"
        ? renewals.overdue
        : renewals.scheduled;
  const rows = items
    .filter(
      (s) =>
        matchesSearch(s, term) &&
        (!department || s.departmentId === department) &&
        (!status || s.status === status) &&
        (!decision || s.decision === decision),
    )
    .sort((a, b) => a[sort].localeCompare(b[sort]) * (asc ? 1 : -1));
  function sortButton(key: SortKey, label: string) {
    const Icon = key !== sort ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
    return (
      <button
        className="flex items-center gap-1.5"
        onClick={() => {
          setAsc(key === sort ? !asc : true);
          setSort(key);
        }}
      >
        {label}
        <Icon size={13} />
      </button>
    );
  }
  return (
    <section className="panel">
      <div className="filters">
        <label className="filter-search">
          <Search size={17} />
          <input
            type="search"
            aria-label="Filter subscriptions by text"
            placeholder="Search subscriptions..."
            value={term}
            onChange={(e) => setTerm(e.target.value)}
          />
        </label>
        {renewalsOnly && (
          <Select aria-label="Renewal period" value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="upcoming">Next 30 days ({renewals.upcoming.length})</option>
            <option value="overdue">Overdue ({renewals.overdue.length})</option>
            <option value="all">All dates</option>
          </Select>
        )}
        <Select
          aria-label="Filter by department"
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
        >
          <option value="">All departments</option>
          {data.departments.map((d) => (
            <option value={d.id} key={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        {!renewalsOnly && (
          <Select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        )}
        <Select
          aria-label="Filter by decision"
          value={decision}
          onChange={(e) => setDecision(e.target.value)}
        >
          <option value="">All decisions</option>
          {decisions.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </Select>
        {(term || department || status || decision) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTerm("");
              setDepartment("");
              setStatus("");
              setDecision("");
            }}
          >
            <SlidersHorizontal />
            Clear
          </Button>
        )}
      </div>
      {rows.length ? (
        <div className="table-scroll">
          <table className="subscription-table">
            <thead>
              <tr>
                <th>{sortButton("name", "Subscription")}</th>
                <th>Department</th>
                <th>Owner</th>
                <th>Amount</th>
                <th>{sortButton("renewalDate", "Renewal date")}</th>
                {!renewalsOnly && <th>Status</th>}
                <th>Decision</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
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
                      <span className="truncate">
                        {s.name}
                        <small className="category-label">{s.category}</small>
                        <small className="date-label">{formatDate(s.renewalDate)}</small>
                      </span>
                    </button>
                  </td>
                  <td>{data.departments.find((d) => d.id === s.departmentId)?.name}</td>
                  <td className="truncate max-w-44">{s.owner}</td>
                  <td className="charge">
                    {money(s.amount, s.currency, true)}
                    <small>
                      {s.currency} · {s.billingCycle}
                    </small>
                  </td>
                  <td>
                    {formatDate(s.renewalDate)}
                    {renewalsOnly && (
                      <small className={s.renewalDate < data.today ? "text-destructive" : ""}>
                        {dueLabel(s.renewalDate, data.today)}
                      </small>
                    )}
                  </td>
                  {!renewalsOnly && (
                    <td>
                      <Badge value={s.status} />
                    </td>
                  )}
                  <td>
                    <Badge value={s.decision} />
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon-sm" variant="ghost" aria-label={"Actions for " + s.name}>
                          <Ellipsis />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-42">
                        <DropdownMenuItem onSelect={() => view(s)}>
                          <Eye />
                          View details
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => open({ mode: "edit", item: s })}>
                          <Pencil />
                          Edit
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => open({ mode: "delete", item: s })}
                        >
                          <Trash2 />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>{items.length ? "No matching subscriptions" : "No subscriptions in this view"}</Empty>
      )}
      <footer className="table-count">
        {rows.length} {rows.length === 1 ? "subscription" : "subscriptions"}
      </footer>
    </section>
  );
}
