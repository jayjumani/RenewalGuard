import { createHash, randomUUID } from "node:crypto";
import { acceptedContent, inputRequired, type ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";
import { BridgeError } from "./bridge";

const approval = z.object({ approved: z.boolean().describe("Approve this exact subscription change?") });

// Codex echoes only an opaque, one-use challenge. Retain no records or user
// input. A changed field or a concurrent edit invalidates the original prompt.
export function approvalFlow() {
  const pending = new Map<string, { digest: string; expires: number }>();
  function verify(key: string) {
    const item = pending.get(key);
    pending.delete(key);
    if (!item || item.expires <= Date.now()) throw new Error("Invalid or expired confirmation.");
    return item.digest;
  }
  function confirm(ctx: ServerContext, message: string, snapshot?: unknown) {
    const digest = createHash("sha256")
      .update(JSON.stringify([message, snapshot]))
      .digest("hex");
    const verified = ctx.mcpReq.requestState<string>();
    if (verified !== undefined) {
      if (verified !== digest)
        throw new BridgeError("The proposed change or record changed. Request fresh approval.");
      const reply = acceptedContent(ctx.mcpReq.inputResponses, "confirmation", approval);
      if (reply?.approved !== true || ctx.mcpReq.signal.aborted)
        throw new BridgeError("Change declined or cancelled. No write sent.");
      return;
    }
    if (ctx.mcpReq.inputResponses) throw new BridgeError("New approval required. No write sent.");
    for (const [key, item] of pending) if (item.expires <= Date.now()) pending.delete(key);
    if (pending.size >= 32)
      throw new BridgeError("Too many outstanding confirmations. Try again later.");
    const requestState = randomUUID();
    pending.set(requestState, { digest, expires: Date.now() + 120000 });
    return inputRequired({
      requestState,
      inputRequests: {
        confirmation: inputRequired.elicit({ message, requestedSchema: approval }),
      },
    });
  }
  return { verify, confirm };
}
