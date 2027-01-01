import { internalRequest } from "../../../../server/internal-http";
import { executeOperation } from "../../../../server/operations";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// One allowlist keeps every bridge path, including unsupported requests,
// behind the same authentication, validation and JSON error handling.
async function handle(request: Request, context: RouteContext<"/api/internal/[...path]">) {
  const { path } = await context.params;
  const allowed = ["GET"];
  if (path[0] === "subscriptions") {
    if (path.length === 1) allowed.push("POST");
    if (path.length === 2) allowed.push("PATCH");
  }
  return internalRequest(request, allowed, (filters, body) =>
    executeOperation(path, request.method, filters, body),
  );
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
