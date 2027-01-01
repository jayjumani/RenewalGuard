import { createMcpHandler } from "@modelcontextprotocol/server";
import { approvalFlow, type ApprovalStore } from "./approval";
import type { ToolBackend } from "./backend";
import { buildServer } from "./tools";

type FormRequest = (
  digest: string,
  signal: AbortSignal,
  send: (id: string) => void
) => Promise<boolean>;

// Older Streamable HTTP clients receive elicitation/create on the originating
// POST's SSE stream. A separate authenticated POST delivers their response.
export async function serveHttp(
  request: Request,
  body: unknown,
  backend: ToolBackend,
  store: ApprovalStore,
  requestForm: FormRequest
) {
  const encoder = new TextEncoder();
  let events: TransformStreamDefaultController<Uint8Array>;
  const stream = new TransformStream<Uint8Array, Uint8Array>({
    start(controller) {
      events = controller;
    },
  });
  function elicit(message: string, digest: string, signal: AbortSignal) {
    return requestForm(digest, signal, (id) => {
      const prompt = {
        jsonrpc: "2.0",
        id,
        method: "elicitation/create",
        params: {
          message,
          requestedSchema: {
            type: "object",
            properties: { approved: { type: "boolean", title: "Approve this exact change?" } },
            required: ["approved"],
          },
        },
      };
      events.enqueue(encoder.encode("event: message\ndata: " + JSON.stringify(prompt) + "\n\n"));
    });
  }
  const handler = createMcpHandler(
    ({ era }) => buildServer(backend, approvalFlow(store, era === "legacy" ? elicit : undefined)),
    { keepAliveMs: 15000 }
  );
  const response = await handler.fetch(request, { parsedBody: body });
  if (!response.body || !response.headers.get("content-type")?.includes("text/event-stream"))
    return response;
  return new Response(response.body.pipeThrough(stream), {
    status: response.status,
    headers: response.headers,
  });
}
