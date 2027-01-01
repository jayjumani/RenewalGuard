import { answerForm, awaitForm, httpApprovals } from "@/server/mcp-approvals";
import { HostedBackend } from "@/server/mcp-backend";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { serveHttp } from "../../../../mcp-server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const limit = 64 * 1024;
const baseHeaders = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const reply = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers: { ...baseHeaders, ...headers } });

async function handle(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return reply(403);
  const token = process.env.RENEWALGUARD_MCP_TOKEN;
  if (!token || !/^[\w.~-]{32,256}$/.test(token)) return reply(503);
  const expected = Buffer.from("Bearer " + token);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied))
    return reply(401, { "WWW-Authenticate": 'Bearer realm="RenewalGuard"' });
  if (request.method !== "POST") return reply(405, { Allow: "POST" });
  if (process.env.NODE_ENV === "production" && !process.env.DATABASE_URL) return reply(503);
  if (new URL(request.url).search) return reply(400);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? ""))
    return reply(415);

  let body: unknown;
  try {
    if (!request.body) return reply(400);
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        return reply(413);
      }
      chunks.push(value);
    }
    const raw = Buffer.concat(chunks).toString("utf8");
    if (raw.includes(token) || raw.includes("\\u0000")) return reply(400);
    body = JSON.parse(raw);
  } catch {
    return reply(400);
  }

  try {
    if (body && typeof body === "object" && !("method" in body)) {
      const response = z.object({ jsonrpc: z.literal("2.0"), id: z.uuid() }).safeParse(body);
      if (!response.success || (!("result" in body) && !("error" in body))) return reply(400);
      const approved =
        z
          .object({
            result: z.object({
              action: z.literal("accept"),
              content: z.object({ approved: z.literal(true) }),
            }),
          })
          .safeParse(body).success && !("error" in body);
      return reply((await answerForm(response.data.id, approved)) ? 202 : 404);
    }
    const response = await serveHttp(request, body, new HostedBackend(), httpApprovals, awaitForm);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", baseHeaders["Cache-Control"]);
    headers.set("Vary", "Authorization, Accept, MCP-Protocol-Version");
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return reply(500);
  }
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };
