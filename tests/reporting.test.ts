import { after, test } from "node:test";
import assert from "node:assert/strict";
import { ZodError } from "zod";
import { closeDatabase } from "../src/server/database";
import {
  getDashboardSummary,
  getDepartmentSpending,
  getActivityHistory,
  getUpcomingRenewals,
} from "../src/server/reports";
import {
  createSubscription,
  deleteSubscription,
  getWorkspace,
  listSubscriptions,
  updateSubscription,
} from "../src/server/subscriptions";
import { calculateSpending } from "../src/lib/metrics";

delete process.env.DATABASE_URL;
process.env.RENEWALGUARD_DATA_DIR = "memory://";
after(closeDatabase);

test("reports match the full dashboard, including twelve months and all five departments", async () => {
  const { overview, departments } = await getWorkspace();
  const dashboard = await getDashboardSummary();
  assert.equal(dashboard.activeSubscriptions, 32);
  assert.equal(dashboard.monthlyExpenditure.toFixed(2), "12737.28");
  assert.equal(dashboard.annualExpenditure.toFixed(2), "152847.36");
  assert.equal(dashboard.upcomingRenewals, 8);
  assert.equal(dashboard.spendingTrends.length, 12);
  assert.deepEqual(dashboard.spendingTrends, overview.history);
  assert.equal(dashboard.spendingChangePercent, overview.change);
  const byTeam = await getDepartmentSpending();
  assert.equal(byTeam.length, 5);
  assert.equal(
    byTeam.reduce((sum, d) => sum + d.activeSubscriptions, 0),
    32,
  );
  assert.equal(byTeam.reduce((sum, d) => sum + d.monthlyExpenditure, 0).toFixed(2), "12737.28");
  assert.equal(byTeam.reduce((sum, d) => sum + d.spendingPercentage, 0).toFixed(2), "100.00");
  const engineering = byTeam.find((d) => d.departmentName === "Engineering")!;
  assert.equal(engineering.activeSubscriptions, 10);
  assert.equal(engineering.monthlyExpenditure, 4982.5);
  assert.equal(engineering.annualExpenditure, 59790);
  assert.equal(engineering.spendingPercentage.toFixed(1), "39.1");
  assert.ok(calculateSpending([], departments).breakdown.every((d) => d.percentage === 0));
});

test("filtered queries combine name, vendor, department, status and decision as literal values", async () => {
  const { subscriptions, departments } = await getWorkspace();
  assert.equal(subscriptions.length, 34);
  const expected = subscriptions.find((s) => s.name === "Slack")!;
  const { items, total } = await listSubscriptions({
    name: " laC ",
    vendor: "TECHNOLOGIES",
    department: "operations",
    departmentId: expected.departmentId,
    status: "Active",
    decision: "Review",
  });
  assert.equal(total, 1);
  assert.deepEqual(items, [expected]);
  assert.deepEqual((await listSubscriptions({ search: "technologies" })).items, [expected]);
  assert.deepEqual((await listSubscriptions({ search: "SLaCk" })).items, [expected]);
  for (const search of ["%", "_", "'"]) {
    assert.equal((await listSubscriptions({ search })).total, 0);
  }
  assert.equal((await listSubscriptions({ status: "Paused" })).total, 1);
  assert.equal(
    (await listSubscriptions({ departmentId: departments.find((d) => d.name === "Sales")!.id })).total,
    4,
  );
  assert.equal((await listSubscriptions({ decision: "Keep", name: "Slack" })).total, 0);
  await assert.rejects(listSubscriptions({ pageSize: 101 }), ZodError);
  await assert.rejects(listSubscriptions({ page: 1.5 }), ZodError);
});

test("renewal sorting and pagination preserve totals and deterministic ties", async () => {
  const rows = await listSubscriptions();
  for (const sortOrder of ["asc", "desc"] as const) {
    const ordered = [...rows].sort(
      (a, b) =>
        (sortOrder === "asc" ? 1 : -1) * a.renewalDate.localeCompare(b.renewalDate) ||
        a.id.localeCompare(b.id),
    );
    const results = [];
    for (let page = 1; page <= 5; page++) {
      const data = await listSubscriptions({ sortBy: "renewalDate", sortOrder, page, pageSize: 10 });
      assert.equal(data.total, 34);
      assert.equal(data.page, page);
      assert.equal(data.pageSize, 10);
      assert.ok(data.items.length <= 10);
      results.push(...data.items);
    }
    assert.deepEqual(results, ordered);
  }
});

test("a decision preserves spend, while a status change and deletion update reports and history", async () => {
  const { today, subscriptions } = await getWorkspace();
  const original = await getDashboardSummary();
  const created = await createSubscription({
    ...subscriptions[0],
    name: "Bridge test",
    decision: "Review",
    amount: 1200,
    billingCycle: "Annual",
    renewalDate: today,
  });
  assert.equal((await getDashboardSummary()).monthlyExpenditure, original.monthlyExpenditure + 100);
  assert.equal((await getUpcomingRenewals({ days: 0 })).count, 1);
  const decision = await updateSubscription(created.id, { ...created, decision: "Cancel" });
  assert.equal((await getDashboardSummary()).monthlyExpenditure, original.monthlyExpenditure + 100);
  await updateSubscription(created.id, { ...decision, status: "Paused", amount: 1500 });
  assert.equal((await getUpcomingRenewals({ days: 0 })).count, 0);
  await deleteSubscription(created.id);
  const activity = await getActivityHistory({ subscriptionId: created.id });
  assert.deepEqual(
    activity.map((a) => a.action),
    ["deleted", "updated", "decision", "created"],
  );
  assert.deepEqual(
    activity.map((a) => a.amount),
    [1500, 1500, 1200, 1200],
  );
  assert.ok(
    activity.every(
      (a) => a.name === created.name && a.createdAt.endsWith("Z") && a.billingCycle === "Annual",
    ),
  );
  assert.equal((await getActivityHistory({ limit: 1 }))[0].id, activity[0].id);
  assert.deepEqual(await getDashboardSummary(), original);
});
