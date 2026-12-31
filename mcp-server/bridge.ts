import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import type { SubscriptionInput } from "../src/lib/model";
import { departments, subscription } from "./contracts";

export class BridgeError extends Error {}
type Query = Record<string, string | number | undefined>;
const uncertainWrite = "Write outcome unknown. Check RenewalGuard before retrying to avoid a duplicate.";

export class Bridge {
  constructor(private readonly token: string | undefined) {}

  get<S extends z.ZodType>(path: string, schema: S, params: Query = {}) {
    return this.request(path, schema, params);
  }

  private async request<S extends z.ZodType>(
    path: string,
    schema: S,
    params: Query,
    method: "GET" | "POST" | "PATCH" = "GET",
    body?: unknown,
  ): Promise<z.output<S>> {
    const url = new URL("http://127.0.0.1:3000/api/internal/" + path);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    if (!this.token)
      throw new BridgeError("RenewalGuard credentials are missing. Check local configuration.");
    let response: Response;
    try {
      response = await fetch(url, {
        method,
        body: JSON.stringify(body),
        headers: {
          Authorization: "Bearer " + this.token,
          ...(body
            ? { "Content-Type": "application/json", "X-RenewalGuard-Approval": "confirmed" }
            : {}),
        },
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      if (method !== "GET") throw new BridgeError(uncertainWrite);
      throw new BridgeError(
        "RenewalGuard is unavailable. Check that the local development app is running.",
      );
    }
    if (response.status === 401) throw new BridgeError("RenewalGuard authentication failed.");
    if (response.status === 403) throw new BridgeError("RenewalGuard requires explicit approval.");
    if (response.status === 409)
      throw new BridgeError("The record changed. Read it again and request new approval.");
    if (response.status === 404) throw new BridgeError("Record not found or local bridge disabled.");
    if (response.status === 400) throw new BridgeError("RenewalGuard rejected the input.");
    if (!response.ok)
      throw new BridgeError(
        method === "GET" ? "RenewalGuard could not complete the request." : uncertainWrite,
      );
    try {
      const raw = await response.text();
      if (raw.includes(this.token)) throw new Error();
      const payload = z.object({ ok: z.literal(true), data: z.unknown() }).parse(JSON.parse(raw));
      const parsed = schema.parse(payload.data);
      if (JSON.stringify(parsed).includes(this.token)) throw new Error();
      return parsed;
    } catch {
      throw new BridgeError(method === "GET" ? "Invalid response from RenewalGuard." : uncertainWrite);
    }
  }

  async save(
    input: SubscriptionInput,
    patch?: { id: string; expected: SubscriptionInput; changes: Partial<SubscriptionInput> },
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
        "Write accepted but verification failed. Check subscription " + saved.id + " before retrying.",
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
