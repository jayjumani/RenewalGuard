import { z } from "zod";
import { decisions, statuses } from "../lib/model";

// HTTP inputs are decimal strings. Internal callers can also supply numbers.
function integer(min: number, max: number) {
  return z
    .union([
      z.number(),
      z
        .string()
        .regex(/^(0|[1-9]\d*)$/)
        .transform(Number),
    ])
    .pipe(z.int().min(min).max(max));
}

const text = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((value) => !value.includes("\0"));

export const subscriptionFilters = z.strictObject({
  search: text.optional(),
  name: text.optional(),
  vendor: text.optional(),
  departmentId: z.uuid().optional(),
  department: text.max(60).optional(),
  status: z.enum(statuses).optional(),
  decision: z.enum(decisions).optional(),
  sortBy: z.enum(["name", "renewalDate"]).default("name"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
  page: integer(1, 1_000_000).default(1),
  pageSize: integer(1, 100).default(25),
});

export type SubscriptionFilters = z.input<typeof subscriptionFilters>;

export const activityFilters = z.strictObject({
  subscriptionId: z.uuid().optional(),
  limit: integer(1, 100).default(20),
});

export const renewalFilters = z.strictObject({
  days: integer(0, 365).default(30),
});
