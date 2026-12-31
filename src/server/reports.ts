import type { z } from "zod";
import { calculateSpending } from "../lib/metrics";
import { activityFilters, renewalFilters } from "./filters";
import {
  getOverviewData,
  getRenewalSummary,
  listActivityLogs,
  listDepartments,
  listSubscriptions,
} from "./subscriptions";

export async function getDashboardSummary() {
  const { today, overview, subscriptions } = await getOverviewData();
  return {
    asOf: today,
    currency: "USD",
    activeSubscriptions: overview.active,
    monthlyExpenditure: overview.monthly,
    annualExpenditure: overview.annual,
    upcomingRenewals: overview.renewals.upcoming.length,
    upcomingRenewalCharges: overview.renewals.due,
    upcomingRequiringReview: overview.renewals.review,
    subscriptionsRequiringReview: subscriptions.filter((s) => s.decision === "Review").length,
    activeChange: overview.activeChange,
    spendingChangePercent: overview.change,
    spendingTrends: overview.history,
  };
}

export async function getDepartmentSpending() {
  const [subscriptions, departments] = await Promise.all([listSubscriptions(), listDepartments()]);
  const { breakdown } = calculateSpending(subscriptions, departments);
  return breakdown.map((department) => ({
    departmentId: department.id,
    departmentName: department.name,
    activeSubscriptions: department.count,
    monthlyExpenditure: department.amount,
    annualExpenditure: department.annual,
    spendingPercentage: department.percentage,
  }));
}

export async function getActivityHistory(input: z.input<typeof activityFilters> = {}) {
  const { subscriptionId, limit } = activityFilters.parse(input);
  return listActivityLogs(subscriptionId, limit);
}

export async function getUpcomingRenewals(input: z.input<typeof renewalFilters> = {}) {
  const { days } = renewalFilters.parse(input);
  const today = new Date().toISOString().slice(0, 10);
  const { upcoming, due, review } = await getRenewalSummary(today, days);
  return { asOf: today, days, count: upcoming.length, dueUSD: due, review, items: upcoming };
}
