import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import type { ApprovalStore } from "../../mcp-server/approval";
import { BridgeError } from "../../mcp-server/backend";
import { query } from "./database";

async function issue(id: string, digest: string, kind: "continuation" | "form") {
  const rows = await query(
    `with expired as (delete from renewalguard_mcp.approvals where expires_at <= now())
     insert into renewalguard_mcp.approvals (id, digest, kind)
     select $1::uuid, $2, $3 where
       (select count(*) from renewalguard_mcp.approvals where expires_at > now()) < 128
     returning id`,
    [id, digest, kind]
  );
  if (!rows.length) throw new BridgeError("Too many pending approvals. Try again later.");
}

// DELETE ... RETURNING is a single-use claim, including across Vercel instances.
export const httpApprovals: ApprovalStore = {
  issue: (key, digest) => issue(key, digest, "continuation"),
  async consume(key) {
    const [row] = await query<{ digest: string }>(
      `delete from renewalguard_mcp.approvals
       where id=$1 and kind='continuation' and expires_at > now() returning digest`,
      [key]
    );
    return row?.digest;
  },
};

export async function answerForm(id: string, accepted: boolean) {
  const rows = await query(
    `update renewalguard_mcp.approvals set accepted=$2::boolean
     where id=$1 and kind='form' and accepted is null and expires_at > now() returning id`,
    // Postgres.js encodes only the boolean true as true for a bool parameter.
    [id, accepted]
  );
  return rows.length === 1;
}

// 2025 clients answer elicitation/create in a separate HTTP POST. Only the
// original tool request, with the original snapshot, can execute the change.
export async function awaitForm(digest: string, signal: AbortSignal, send: (id: string) => void) {
  const id = randomUUID();
  await issue(id, digest, "form");
  try {
    send(id);
    const deadline = Date.now() + 90_000;
    while (!signal.aborted && Date.now() < deadline) {
      await wait(1000, undefined, { signal });
      const [answer] = await query<{ accepted: boolean }>(
        `delete from renewalguard_mcp.approvals where id=$1 and kind='form' and digest=$2
         and accepted is not null and expires_at > now() returning accepted`,
        [id, digest]
      );
      if (answer) return answer.accepted;
    }
    return false;
  } finally {
    await query("delete from renewalguard_mcp.approvals where id=$1 and kind='form'", [id]);
  }
}
