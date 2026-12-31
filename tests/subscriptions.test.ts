import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeDatabase } from "../src/server/database";
import {
  createSubscription,
  getSubscription,
  listSubscriptions,
  updateSubscription,
  deleteSubscription,
  getRenewalSummary,
  getWorkspace,
} from "../src/server/subscriptions";
import { calculateRenewalSummary, monthlyHistory, monthlyUSD } from "../src/lib/metrics";
import type { Activity, Subscription } from "../src/lib/model";

delete process.env.DATABASE_URL;
const testDirectory = mkdtempSync(join(tmpdir(), "renewalguard-test-"));
process.env.RENEWALGUARD_DATA_DIR = testDirectory;
after(async () => {
  await closeDatabase();
  rmSync(testDirectory, { recursive: true, force: true });
});

test("local schema, seed and historical totals agree", async () => {
  const { overview, subscriptions } = await getWorkspace();
  assert.equal(overview.active, 32);
  assert.equal(subscriptions.length, 34);
  assert.equal(overview.renewals.upcoming.length, 8);
  assert.ok(Math.abs(overview.monthly - overview.history.at(-1)!.amount) < 0.01);
  assert.equal(overview.history.length, 12);
  assert.equal(overview.annual, overview.monthly * 12);
});

test("mutations persist and update spend, upcoming renewals and audit history", async () => {
  const { today, subscriptions, overview } = await getWorkspace();
  const created = await createSubscription({
    ...subscriptions[0],
    name: "Test's product",
    amount: 1200,
    billingCycle: "Annual",
    renewalDate: today,
    decision: "Keep",
    notes: "Test notes",
  });
  await closeDatabase();
  assert.deepEqual(await getSubscription(created.id), created);
  assert.equal((await getRenewalSummary()).upcoming.length, 9);
  assert.equal((await getWorkspace()).overview.monthly, overview.monthly + 100);
  const updated = await updateSubscription(created.id, {
    ...created,
    status: "Cancelled",
    decision: "Cancel",
  });
  assert.equal(updated.status, "Cancelled");
  assert.equal((await getWorkspace()).overview.active, overview.active);
  assert.equal((await getRenewalSummary()).upcoming.length, 8);
  await assert.rejects(createSubscription({ ...created, amount: -50 }));
  await assert.rejects(updateSubscription(created.id, { ...created, renewalDate: "2025-02-29" }));
  await deleteSubscription(created.id);
  assert.equal(await getSubscription(created.id), null);
  assert.equal((await listSubscriptions()).length, subscriptions.length);
  const { activity } = await getWorkspace();
  assert.deepEqual(
    activity.slice(0, 3).map((a) => a.action),
    ["deleted", "decision", "created"],
  );
});

test("deleting a plan preserves prior months and price changes across the year boundary", () => {
  const event = (createdAt: string, action: Activity["action"], amount: number): Activity => ({
    id: createdAt,
    subscriptionId: "1",
    name: "Annual plan",
    actor: "Test user",
    decision: "Keep",
    status: "Active",
    currency: "USD",
    billingCycle: "Annual",
    createdAt,
    amount,
    action,
  });
  const history = monthlyHistory(
    [
      event("2027-02-01", "deleted", 240),
      event("2027-01-01", "updated", 240),
      event("2026-12-31", "created", 120),
    ],
    "2027-02-02",
  );
  assert.deepEqual(
    history.slice(-4).map((month) => month.amount),
    [0, 10, 20, 0],
  );
});

test("renewals include today and day 30, omitting paused and cancelled subscriptions", () => {
  const item = (renewalDate: string, status = "Active") =>
    ({ renewalDate, status, amount: 100, currency: "USD" }) as Subscription;
  const summary = calculateRenewalSummary(
    [
      item("2026-12-31"),
      item("2027-01-01"),
      item("2027-01-31", "Trial"),
      item("2027-02-01"),
      item("2027-01-15", "Cancelled"),
      item("2027-01-02", "Paused"),
    ],
    "2027-01-01",
  );
  assert.equal(summary.upcoming.length, 2);
  assert.equal(summary.due, 200);
  assert.equal(summary.overdue.length, 1);
  assert.equal(monthlyUSD({ amount: 300, currency: "CAD", billingCycle: "Quarterly" }), 74);
});
