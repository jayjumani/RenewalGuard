import { z } from "zod";

export const cycles = ["Monthly", "Quarterly", "Annual"] as const;
export const statuses = ["Active", "Trial", "Paused", "Cancelled"] as const;
export const decisions = ["Keep", "Review", "Cancel"] as const;
export const currencies = ["USD", "EUR", "GBP", "CAD", "AUD", "INR", "JPY"] as const;
export const subscriptionSchema = z.object({
  name: z.string().trim().min(1).max(100),
  vendor: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(60),
  departmentId: z.uuid(),
  owner: z.string().trim().min(1).max(100),
  amount: z.number().min(0).max(999999999999.99).multipleOf(0.01),
  currency: z.enum(currencies),
  billingCycle: z.enum(cycles),
  renewalDate: z.iso.date(),
  status: z.enum(statuses),
  decision: z.enum(decisions),
  notes: z.string().trim().max(3000),
});
export const profileSchema = z.object({
  fullName: z.string().trim().min(1).max(80),
  email: z.email().max(254),
  workspace: z.string().trim().min(1).max(80),
});

export type SubscriptionInput = z.infer<typeof subscriptionSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Subscription = SubscriptionInput & { id: string };
export type Department = { id: string; name: string };
export type Activity = Pick<
  Subscription,
  "name" | "decision" | "billingCycle" | "currency" | "amount" | "status"
> & {
  id: string;
  subscriptionId: string;
  actor: string;
  action: "created" | "updated" | "deleted" | "decision";
  createdAt: string;
};
