import type { Activity, Department, Subscription } from "./model";

// USD per unit. Explicit, fixed planning rates, never applied to the stored charge.
export const rates = { USD: 1, EUR: 1.1, GBP: 1.28, CAD: 0.74, AUD: 0.66, INR: 0.012, JPY: 0.0067 };
const months = { Monthly: 1, Quarterly: 3, Annual: 12 };
type Charge = Pick<Subscription, "amount" | "currency" | "billingCycle">;
export function monthlyUSD(item: Charge) {
  return (item.amount * rates[item.currency]) / months[item.billingCycle];
}

export function daysUntil(date: string, today: string) {
  return (Date.parse(date) - Date.parse(today)) / 86400000;
}

export function calculateRenewalSummary(
  items: Subscription[],
  today = new Date().toISOString().slice(0, 10),
  days = 30,
) {
  const scheduled = items
    .filter((s) => s.status === "Active" || s.status === "Trial")
    .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));
  const upcoming = scheduled.filter(
    (s) => s.renewalDate >= today && daysUntil(s.renewalDate, today) <= days,
  );
  return {
    scheduled,
    upcoming,
    overdue: scheduled.filter((s) => s.renewalDate < today),
    due: upcoming.reduce((total, item) => total + item.amount * rates[item.currency], 0),
    review: upcoming.filter((s) => s.decision === "Review").length,
  };
}

// Replay immutable change events in time order. A deleted subscription still
// contributes to months when it was active. The current month is month-to-date.
export function monthlyHistory(logs: Activity[], today: string) {
  const events = [...logs].reverse(); // database returns latest event first
  const ledger = new Map<string, number>();
  let cursor = 0;
  const date = new Date(today);
  return Array.from({ length: 12 }, (_, index) => {
    const month = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + index - 11, 1));
    const until = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));
    while (cursor < events.length && new Date(events[cursor].createdAt) < until) {
      const event = events[cursor++];
      if (event.action === "deleted" || event.status !== "Active") ledger.delete(event.subscriptionId);
      else ledger.set(event.subscriptionId, monthlyUSD(event));
    }
    return {
      month: month.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      year: month.getUTCFullYear(),
      active: ledger.size,
      amount: [...ledger.values()].reduce((sum, amount) => sum + amount, 0),
    };
  });
}

export function calculateSpending(subscriptions: Subscription[], departments: Department[]) {
  const active = subscriptions.filter((s) => s.status === "Active");
  const monthly = active.reduce((sum, item) => sum + monthlyUSD(item), 0);
  const breakdown = departments
    .map((d) => {
      const members = active.filter((s) => s.departmentId === d.id);
      const amount = members.reduce((sum, item) => sum + monthlyUSD(item), 0);
      return {
        ...d,
        amount,
        count: members.length,
        annual: amount * 12,
        percentage: monthly ? (amount / monthly) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);
  return { active: active.length, monthly, annual: monthly * 12, breakdown };
}

export function calculateOverview(
  subscriptions: Subscription[],
  departments: Department[],
  logs: Activity[],
  today: string,
) {
  const spending = calculateSpending(subscriptions, departments);
  const history = monthlyHistory(logs, today);
  const previous = history[history.length - 2];
  return {
    ...spending,
    history,
    activeChange: spending.active - previous.active,
    change: previous.amount ? (spending.monthly / previous.amount - 1) * 100 : null,
    renewals: calculateRenewalSummary(subscriptions, today),
  };
}

export function matchesSearch(s: Subscription, term: string) {
  return [s.name, s.vendor, s.category, s.owner].some((value) =>
    value.toLowerCase().includes(term.trim().toLowerCase()),
  );
}
