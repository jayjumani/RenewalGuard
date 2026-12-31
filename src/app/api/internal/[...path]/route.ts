import { z } from "zod";
import { internalRequest } from "../../../../server/internal-http";
import { bridgeFields, updateRequest } from "../../../../lib/bridge-input";
import {
  getActivityHistory,
  getDashboardSummary,
  getDepartmentSpending,
  getUpcomingRenewals,
} from "../../../../server/reports";
import {
  createSubscription,
  getSubscription,
  listSubscriptions,
  listDepartments,
  updateSubscription,
} from "../../../../server/subscriptions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noFilters = z.strictObject({});

// One allowlist keeps every bridge path, including unsupported requests,
// behind the same authentication, validation and JSON error handling.
async function handle(request: Request, context: RouteContext<"/api/internal/[...path]">) {
  const { path } = await context.params;
  const allowed = ["GET"];
  if (path[0] === "subscriptions") {
    if (path.length === 1) allowed.push("POST");
    if (path.length === 2) allowed.push("PATCH");
  }
  return internalRequest(request, allowed, async (filters, body) => {
    if (request.method !== "GET") {
      const patch = request.method === "PATCH" ? updateRequest.parse(body) : null;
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
  });
}

// Unsupported verbs receive the same JSON envelope and never reach a service.
export {
  handle as GET,
  handle as HEAD,
  handle as OPTIONS,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
};
