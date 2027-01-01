import { acceptedContent, inputRequired, type ServerContext } from "@modelcontextprotocol/server";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { BridgeError } from "./backend";

const approval = z.object({
  approved: z.boolean().describe("Approve this exact subscription change?"),
});

export interface ApprovalStore {
  issue(key: string, digest: string): Promise<void>;
  consume(key: string): Promise<string | undefined>;
}

// STDIO has a single process for the lifetime of the connection.
function localApprovals(): ApprovalStore {
  const pending = new Map<string, { digest: string; expires: number }>();
  return {
    async issue(key, digest) {
      for (const [id, item] of pending) if (item.expires <= Date.now()) pending.delete(id);
      if (pending.size >= 32)
        throw new BridgeError("Too many outstanding confirmations. Try again later.");
      pending.set(key, { digest, expires: Date.now() + 120000 });
    },
    async consume(key) {
      const item = pending.get(key);
      pending.delete(key);
      if (item && item.expires > Date.now()) return item.digest;
    },
  };
}

export function approvalFlow(
  store = localApprovals(),
  requestForm?: (message: string, digest: string, signal: AbortSignal) => Promise<boolean>
) {
  async function verify(key: string) {
    const digest = await store.consume(z.uuid().parse(key));
    if (!digest) throw new Error("Invalid or expired confirmation.");
    return digest;
  }
  async function confirm(ctx: ServerContext, message: string, snapshot?: unknown) {
    const digest = createHash("sha256")
      .update(JSON.stringify([message, snapshot]))
      .digest("hex");
    const verified = ctx.mcpReq.requestState<string>();
    const cancelled = "Change declined or cancelled. No write sent.";
    if (verified !== undefined) {
      if (verified !== digest)
        throw new BridgeError("The proposed change or record changed. Request fresh approval.");
      const reply = acceptedContent(ctx.mcpReq.inputResponses, "confirmation", approval);
      if (reply?.approved !== true || ctx.mcpReq.signal.aborted) throw new BridgeError(cancelled);
      return;
    }
    if (ctx.mcpReq.inputResponses) throw new BridgeError("New approval required. No write sent.");
    if (requestForm) {
      const accepted = await requestForm(message, digest, ctx.mcpReq.signal);
      if (!accepted || ctx.mcpReq.signal.aborted) throw new BridgeError(cancelled);
      return;
    }
    const requestState = randomUUID();
    await store.issue(requestState, digest);
    return inputRequired({
      requestState,
      inputRequests: {
        confirmation: inputRequired.elicit({ message, requestedSchema: approval }),
      },
    });
  }
  return { verify, confirm };
}
