import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { GET, POST } from "../src/app/api/mcp/route";
import { closeDatabase, query } from "../src/server/database";
import { getSubscription, listSubscriptions } from "../src/server/subscriptions";

// Isolated unit-test fixture only. No project credentials or persistent data.
delete process.env.DATABASE_URL;
process.env.RENEWALGUARD_DATA_DIR = "memory://";
const token = randomBytes(32).toString("hex");
process.env.RENEWALGUARD_MCP_TOKEN = token;
const headers = {
  authorization: "Bearer " + token,
  "content-type": "application/json",
  accept: "application/json, text/event-stream",
};
const url = "https://example.test/api/mcp";
const protocol = "2026-07-28";
const meta = {
  "io.modelcontextprotocol/protocolVersion": protocol,
  "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
  "io.modelcontextprotocol/clientCapabilities": { elicitation: { form: {} } },
};
const fixture = {
  name: "HTTP test",
  vendor: "Test",
  category: "Tools",
  owner: "Tester",
  departmentId: "",
  amount: 25,
  currency: "USD",
  billingCycle: "Monthly",
  renewalDate: "2027-02-01",
  status: "Active",
  decision: "Review",
  notes: "",
};
before(async () => {
  const ddl = await readFile("supabase/migrations/002_mcp_approvals.sql", "utf8");
  for (const part of ddl.split(";")) if (part.trim()) await query(part);
  fixture.departmentId = (await listSubscriptions())[0].departmentId;
});
after(closeDatabase);

function post(body: unknown, extra: Record<string, string> = {}) {
  return POST(
    new Request(url, {
      method: "POST",
      headers: { ...headers, ...extra },
      body: JSON.stringify(body),
    })
  );
}
function send(method: string, params: object = {}) {
  return post({ jsonrpc: "2.0", id: 1, method, params });
}
async function call(name: string, args: object = {}, requestState?: string, approved = true) {
  const res = await post(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name,
        arguments: args,
        _meta: meta,
        ...(requestState && {
          requestState,
          inputResponses: { confirmation: { action: "accept", content: { approved } } },
        }),
      },
    },
    { "mcp-protocol-version": protocol, "mcp-method": "tools/call", "mcp-name": name }
  );
  const body = await res.text();
  assert(!body.includes(token));
  assert.equal(res.status, 200, body);
  return JSON.parse(body);
}

test("MCP requests fail closed without the dedicated bearer, and reject cross-origin input", async () => {
  assert.equal((await GET(new Request(url))).status, 401);
  assert.equal((await post({}, { authorization: "Bearer wrong" })).status, 401);
  assert.equal((await post({}, { origin: "https://foreign.test" })).status, 403);
  assert.equal((await GET(new Request(url, { headers }))).status, 405);
  assert.equal((await post({}, { "content-type": "text/plain" })).status, 415);
  assert.equal(
    (await POST(new Request(url + "?token=ignored", { method: "POST", headers }))).status,
    400
  );
  assert.equal((await post({ data: "x".repeat(65536) })).status, 413);
  delete process.env.RENEWALGUARD_MCP_TOKEN;
  try {
    assert.equal((await post({})).status, 503);
  } finally {
    process.env.RENEWALGUARD_MCP_TOKEN = token;
  }
});

test("legacy discovery and all six structured read tools use the existing workspace", async () => {
  const init = await send("initialize", {
    protocolVersion: "2025-11-25",
    clientInfo: { name: "legacy", version: "1" },
    capabilities: { elicitation: { form: {} } },
  });
  assert.equal(init.status, 200);
  assert.match(await init.text(), /"protocolVersion":"2025-11-25"/);
  assert.equal((await post({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  const res = await send("tools/list");
  const raw = await res.text();
  assert.equal(res.status, 200, raw);
  const discovered = JSON.parse(raw.split("data: ")[1].trim()).result.tools;
  assert.equal(discovered.length, 8);
  const list = (await call("list_subscriptions", { pageSize: 100 })).result.structuredContent;
  assert.equal(list.total, 34);
  const item = (await call("get_subscription", { id: list.items[0].id })).result.structuredContent;
  assert.deepEqual(item, list.items[0]);
  assert.equal(
    (await call("get_dashboard_summary")).result.structuredContent.activeSubscriptions,
    32
  );
  assert.equal((await call("get_departments")).result.structuredContent.departments.length, 5);
  assert.equal(
    (await call("get_activity_history", { limit: 100 })).result.structuredContent.activity.length,
    48
  );
  assert.equal((await call("get_upcoming_renewals")).result.structuredContent.days, 30);
  const bad = await call("list_subscriptions", { pageSize: 1200 });
  assert(bad.error || bad.result.isError);
});

test("new HTTP instances preserve one-use approvals, bind amounts, read back both writes", async () => {
  const create = (key?: string, approved = true) =>
    call("create_subscription", fixture, key, approved);
  const prompt = (await create()).result;
  assert.equal(prompt.resultType, "input_required");
  assert.equal((await listSubscriptions()).length, 34);
  assert((await create(prompt.requestState, false)).result.isError);
  const changed = (await create()).result;
  assert(
    (await call("create_subscription", { ...fixture, amount: 12 }, changed.requestState)).result
      .isError
  );
  const expired = (await create()).result;
  await query("update renewalguard_mcp.approvals set expires_at=now() where id=$1", [
    expired.requestState,
  ]);
  assert((await create(expired.requestState)).error);
  const accepted = (await create()).result;
  const row = (await create(accepted.requestState)).result.structuredContent;
  assert.equal(row.verified, true);
  assert((await create(accepted.requestState)).error);
  const id = row.subscription.id;
  assert.equal((await getSubscription(id))?.amount, 25);
  const args = { id, changes: { amount: 31 } };
  const update = (await call("update_subscription", args)).result;
  const stale = (await call("update_subscription", { id, changes: { amount: 39 } })).result;
  const saved = (await call("update_subscription", args, update.requestState)).result
    .structuredContent;
  assert.equal(saved.verified, true);
  assert(
    (await call("update_subscription", { id, changes: { amount: 39 } }, stale.requestState)).result
      .isError
  );
  assert.equal((await getSubscription(id))?.amount, 31);
  assert.equal((await listSubscriptions()).length, 35);
});

for (const approved of [false, true]) {
  test(
    `2025 streaming confirmation with approved=${approved} over a second POST`,
    { timeout: 15000 },
    async () => {
      const name = approved ? "Legacy accepted" : "Legacy declined";
      const res = await send("tools/call", {
        name: "create_subscription",
        arguments: { ...fixture, name },
      });
      assert.match(res.headers.get("content-type") ?? "", /text\/event-stream/);
      const reader = res.body!.getReader();
      const next = async () => {
        const chunk = await reader.read();
        return JSON.parse(new TextDecoder().decode(chunk.value).split("data: ")[1].trim());
      };
      const form = await next();
      assert.equal(form.method, "elicitation/create");
      assert.match(form.params.message, /Legacy/);
      assert.equal((await listSubscriptions({ name })).total, 0);
      const response = {
        jsonrpc: "2.0",
        id: form.id,
        result: { action: "accept", content: { approved } },
      };
      assert.equal((await post({ ...response, id: randomUUID() })).status, 404);
      assert.equal((await post(response)).status, 202);
      assert.equal((await post(response)).status, 404);
      const result = await next();
      if (approved) assert.equal(result.result.structuredContent.verified, true);
      else assert.equal(result.result.isError, true);
      assert.equal((await listSubscriptions({ name })).total, approved ? 1 : 0);
      await reader.cancel();
    }
  );
}
