import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { StaleSubscription } from "./subscriptions";

const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const localHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;
const localAddresses = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

// The dev server binds to loopback. Also reject foreign authorities, browser
// origins and proxy chains. Forwarded headers never grant access.
function isLocal(request: Request) {
  const h = request.headers;
  const url = new URL(request.url);
  if (!localHost.test(url.host) || !localHost.test(h.get("host") ?? url.host)) return false;
  if (h.has("origin") || h.has("forwarded") || h.has("via")) return false;
  if (h.has("x-forwarded-host") && !localHost.test(h.get("x-forwarded-host")!)) return false;
  return ["x-forwarded-for", "x-real-ip"].every((name) => {
    const address = h.get(name);
    return address === null || localAddresses.has(address);
  });
}

function authorized(request: Request) {
  const token = process.env.RENEWALGUARD_BRIDGE_TOKEN;
  if (!token || !/^[A-Za-z0-9._~+\/-]{32,256}={0,2}$/.test(token)) return false;
  const match = /^Bearer ([^\s,]+)$/i.exec(request.headers.get("authorization") ?? "");
  if (!match) return false;
  const supplied = Buffer.from(match[1]);
  const expected = Buffer.from(token);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function failure(status: number, code: string, message: string, extra: Record<string, string> = {}) {
  return Response.json(
    { ok: false, error: { code, message } },
    { status, headers: { ...headers, ...extra } },
  );
}

const notFound = () => failure(404, "NOT_FOUND", "Resource not found.");
const invalid = () => failure(400, "INVALID_PARAMETERS", "Invalid request parameters.");

export async function internalRequest(
  request: Request,
  allowed: string[],
  execute: (params: Record<string, string>, body: unknown) => Promise<unknown>,
) {
  try {
    if (process.env.NODE_ENV !== "development" || !isLocal(request)) return notFound();
    if (!authorized(request)) {
      return failure(401, "UNAUTHORIZED", "Bearer token required.", { "WWW-Authenticate": "Bearer" });
    }
    if (!allowed.includes(request.method)) {
      return failure(405, "METHOD_NOT_ALLOWED", "Unsupported method.", { Allow: allowed.join(", ") });
    }
    const search = new URL(request.url).searchParams;
    const params = Object.fromEntries(search);
    if (Object.keys(params).length !== search.size) return invalid();
    let body: unknown;
    if (request.method !== "GET") {
      if (request.headers.get("x-renewalguard-approval") !== "confirmed") {
        return failure(403, "APPROVAL_REQUIRED", "Explicit user approval required.");
      }
      if (search.size || request.headers.get("content-type")?.split(";")[0] !== "application/json") {
        return invalid();
      }
      try {
        const raw = await request.text();
        if (raw.length > 32768 || raw.includes("\\u0000")) return invalid();
        body = JSON.parse(raw);
      } catch {
        return invalid();
      }
    }
    const data = await execute(params, body);
    if (data == null) return notFound();
    return Response.json({ ok: true, data }, { headers });
  } catch (error) {
    if (error instanceof StaleSubscription) {
      return failure(409, "STALE_SUBSCRIPTION", "Record changed. Read it again before approving.");
    }
    if (error instanceof z.ZodError) return invalid();
    return failure(500, "INTERNAL_ERROR", "Unable to complete the request.");
  }
}
