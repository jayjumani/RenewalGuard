import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { SubscriptionInput } from "../src/lib/model";
import { departments, subscription } from "./contracts";

export class BridgeError extends Error {}
export type Query = Record<string, string | number | undefined>;
export const uncertainWrite =
  "Write outcome unknown. Check RenewalGuard before retrying to avoid a duplicate.";

export abstract class ToolBackend {
  get<S extends z.ZodType>(path: string, schema: S, params: Query = {}) {
    return this.request(path, schema, params);
  }

  protected abstract request<S extends z.ZodType>(
    path: string,
    schema: S,
    params: Query,
    method?: "GET" | "POST" | "PATCH",
    body?: unknown
  ): Promise<z.output<S>>;

  async save(
    input: SubscriptionInput,
    patch?: { id: string; expected: SubscriptionInput; changes: Partial<SubscriptionInput> }
  ) {
    const saved = patch
      ? await this.request("subscriptions/" + patch.id, subscription, {}, "PATCH", {
          expected: patch.expected,
          changes: patch.changes,
        })
      : await this.request("subscriptions", subscription, {}, "POST", input);
    try {
      const verified = await this.lookup(patch?.id ?? saved.id);
      if (
        !isDeepStrictEqual(saved, verified) ||
        !isDeepStrictEqual(verified, { ...input, id: verified.id })
      )
        throw new Error();
      return verified;
    } catch {
      throw new BridgeError(
        "Write accepted but verification failed. Check subscription " +
          saved.id +
          " before retrying."
      );
    }
  }

  async lookup(id: string) {
    const row = await this.get("subscriptions/" + id, subscription);
    if (row.id !== id) throw new BridgeError("Unexpected subscription returned by RenewalGuard.");
    return row;
  }

  async departmentNames() {
    const rows = await this.get("departments", departments);
    const names = new Map(rows.map((d) => [d.departmentId, d.departmentName]));
    return (id: string) => {
      const name = names.get(id);
      if (!name) throw new BridgeError("Unknown department. Refresh get_departments.");
      return name;
    };
  }
}
