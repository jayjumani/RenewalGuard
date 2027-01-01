import { z } from "zod";
import { bridgeFields, updateRequest } from "../lib/bridge-input";
import {
  getActivityHistory,
  getDashboardSummary,
  getDepartmentSpending,
  getUpcomingRenewals,
} from "./reports";
import {
  createSubscription,
  getSubscription,
  listDepartments,
  listSubscriptions,
  updateSubscription,
} from "./subscriptions";

const noFilters = z.strictObject({});

// Shared, validated operations. The local HTTP bridge and hosted MCP route
// each enforce their own authentication before reaching this dispatcher.
export async function executeOperation(
  path: string[],
  method: string,
  filters: Record<string, string | number | undefined>,
  body?: unknown
) {
  if (method !== "GET") {
    if (
      path[0] !== "subscriptions" ||
      !((method === "POST" && path.length === 1) || (method === "PATCH" && path.length === 2))
    )
      return null;
    const patch = method === "PATCH" ? updateRequest.parse(body) : null;
    const input = bridgeFields.parse(patch ? { ...patch.expected, ...patch.changes } : body);
    const departments = await listDepartments();
    z.literal(departments.map((d) => d.id)).parse(input.departmentId);
    return patch
      ? updateSubscription(z.uuid().parse(path[1]), input, patch.expected)
      : createSubscription(input);
  }
  if (path.length === 2 && path[0] === "subscriptions") {
    noFilters.parse(filters);
    return getSubscription(path[1]);
  }
  if (path.length !== 1) return null;
  switch (path[0]) {
    case "dashboard":
      noFilters.parse(filters);
      return getDashboardSummary();
    case "subscriptions":
      return listSubscriptions(filters);
    case "renewals":
      return getUpcomingRenewals(filters);
    case "departments":
      noFilters.parse(filters);
      return getDepartmentSpending();
    case "activity":
      return getActivityHistory(filters);
    default:
      return null;
  }
}
