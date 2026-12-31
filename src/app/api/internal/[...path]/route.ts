import { z } from "zod";
import { internalRead } from "../../../../server/internal-http";
import {
  getActivityHistory,
  getDashboardSummary,
  getDepartmentSpending,
  getUpcomingRenewals,
} from "../../../../server/reports";
import { getSubscription, listSubscriptions } from "../../../../server/subscriptions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const noFilters = z.strictObject({});

// One allowlist keeps every bridge path, including unsupported requests,
// behind the same authentication, validation and JSON error handling.
async function handle(request: Request, context: RouteContext<"/api/internal/[...path]">) {
  return internalRead(request, async (filters) => {
    const { path } = await context.params;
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
