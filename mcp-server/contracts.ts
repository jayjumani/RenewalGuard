import { z } from "zod";
import { bridgeFields as fields } from "../src/lib/bridge-input";

// Only validation contracts are shared across the process boundary.
export const subscription = fields.extend({ id: z.uuid() });
export const detail = subscription.extend({ department: z.string() });
const count = z.int().nonnegative();
const cost = z.number().nonnegative();
export const dashboard = z.object({
  asOf: z.iso.date(),
  currency: z.literal("USD"),
  activeSubscriptions: count,
  monthlyExpenditure: cost,
  annualExpenditure: cost,
  upcomingRenewals: count,
  upcomingRenewalCharges: cost,
  upcomingRequiringReview: count,
  subscriptionsRequiringReview: count,
  activeChange: z.int(),
  spendingChangePercent: z.number().nullable(),
  spendingTrends: z
    .array(
      z.object({
        month: z.string(),
        year: z.int(),
        active: count,
        amount: cost,
      }),
    )
    .length(12),
});
export const page = z.object({
  items: z.array(subscription),
  total: count,
  page: z.int().positive(),
  pageSize: z.int().positive(),
});
export const renewals = z.object({
  asOf: z.iso.date(),
  days: count,
  count,
  dueUSD: cost,
  review: count,
  items: z.array(subscription),
});
export const departments = z.array(
  z.object({
    departmentId: z.uuid(),
    departmentName: z.string().min(1),
    activeSubscriptions: count,
    monthlyExpenditure: cost,
    annualExpenditure: cost,
    spendingPercentage: cost,
  }),
);
export const activity = z.array(
  fields
    .pick({
      name: true,
      status: true,
      decision: true,
      amount: true,
      currency: true,
      billingCycle: true,
    })
    .extend({
      id: z.string(),
      subscriptionId: z.uuid(),
      actor: z.string(),
      action: z.enum(["created", "updated", "deleted", "decision"]),
      createdAt: z.iso.datetime(),
    }),
);
