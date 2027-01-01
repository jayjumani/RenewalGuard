import type { z } from "zod";
import { BridgeError, ToolBackend, uncertainWrite, type Query } from "../../mcp-server/backend";
import { executeOperation } from "./operations";
import { StaleSubscription } from "./subscriptions";

// Same validated operations as the local HTTP bridge, with no loopback hop.
// ToolBackend.save performs the independent read-back and exact comparison.
export class HostedBackend extends ToolBackend {
  protected async request<S extends z.ZodType>(
    path: string,
    schema: S,
    params: Query,
    method: "GET" | "POST" | "PATCH" = "GET",
    body?: unknown
  ): Promise<z.output<S>> {
    try {
      const result = await executeOperation(path.split("/"), method, params, body);
      if (result == null && method === "GET") throw new BridgeError("Record not found or removed.");
      return schema.parse(result);
    } catch (error) {
      if (error instanceof StaleSubscription)
        throw new BridgeError("The record changed. Read it again and request new approval.");
      if (method !== "GET") throw new BridgeError(uncertainWrite);
      throw error;
    }
  }
}
