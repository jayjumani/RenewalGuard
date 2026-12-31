import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { PassThrough } from "node:stream";
import { createInterface } from "node:readline";
import { test, type TestContext } from "node:test";
import { serveStdio, StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { Bridge } from "../bridge";
import { buildServer } from "../tools";

const token = randomBytes(32).toString("hex");
const departmentId = randomUUID();
const id = randomUUID();
const input = {
  name: "Test",
  vendor: "Vendor",
  category: "Tools",
  owner: "Owner",
  departmentId,
  amount: 30,
  billingCycle: "Monthly",
  currency: "USD",
  status: "Active",
  decision: "Review",
  renewalDate: "2027-06-01",
  notes: "",
};
const department = {
  departmentId,
  departmentName: "Test team",
  activeSubscriptions: 1,
  monthlyExpenditure: 30,
  annualExpenditure: 360,
  spendingPercentage: 100,
};
const ok = (data: unknown) => Response.json({ ok: true, data });

// Exercise the SDK's actual stdio protocol with no real credentials or local database.
async function session(t: TestContext, canConfirm = true, modern = false) {
  const input = new PassThrough(),
    output = new PassThrough();
  const lines = createInterface({ input: output })[Symbol.asyncIterator]();
  const handle = serveStdio(() => buildServer(new Bridge(token)), {
    transport: new StdioServerTransport(input, output),
  });
  t.after(() => handle.close());
  const send = (data: object) => input.write(JSON.stringify({ jsonrpc: "2.0", ...data }) + "\n");
  async function read() {
    const { value } = await lines.next();
    assert.equal(typeof value, "string");
    assert(!value.includes(token));
    return JSON.parse(value);
  }
  if (!modern) {
    send({
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-11-25",
        clientInfo: { name: "test", version: "1" },
        capabilities: canConfirm ? { elicitation: { form: {} } } : {},
      },
    });
    assert.equal((await read()).result.serverInfo.name, "renewalguard");
    send({ method: "notifications/initialized" });
  }
  const call = (name: string, args: object) =>
    send({ method: "tools/call", id: 2, params: { name, arguments: args } });
  return { send, read, call };
}

function simulate(t: TestContext, ...responses: Response[]) {
  const calls: Request[] = [];
  t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    const req = new Request(url, init);
    assert.equal(req.headers.get("authorization"), "Bearer " + token);
    assert.equal(req.redirect, "error");
    calls.push(req);
    const response = responses.shift();
    if (!response) throw new Error("No more responses");
    return response;
  });
  return calls;
}

test("discovery exposes eight typed tools without deletion or a model-controlled approval flag", async (t) => {
  const { send, read, call } = await session(t);
  send({ id: 2, method: "tools/list", params: {} });
  const { tools } = (await read()).result;
  assert.equal(tools.length, 8);
  for (const tool of tools) {
    assert(tool.outputSchema);
    assert.equal(
      tool.annotations.readOnlyHint,
      !["create_subscription", "update_subscription"].includes(tool.name),
    );
    assert(!tool.name.includes("delete"));
  }
  const calls = simulate(t);
  call("create_subscription", { ...input, approved: true });
  assert((await read()).result.isError);
  assert.equal(calls.length, 0);
});

test("declined approval and a client without form support both prevent writes", async (t) => {
  for (const canConfirm of [true, false]) {
    const calls = simulate(t, ok([department]), ok([department]));
    const { read, send, call } = await session(t, canConfirm);
    call("create_subscription", input);
    if (canConfirm) {
      const prompt = await read();
      assert.equal(prompt.method, "elicitation/create");
      send({ id: prompt.id, result: { action: "decline" } });
    }
    assert((await read()).result.isError);
    assert(calls.every((c) => c.method === "GET"));
    t.mock.restoreAll();
  }
});

test("confirmed creation returns only after a matching independent read", async (t) => {
  const row = { ...input, id };
  const calls = simulate(t, ok([department]), ok([department]), ok(row), ok(row));
  const { read, send, call } = await session(t);
  call("create_subscription", input);
  const prompt = await read();
  assert.equal(prompt.method, "elicitation/create");
  assert.match(prompt.params.message, /Test team/);
  assert.equal(calls.length, 1);
  send({ id: prompt.id, result: { action: "accept", content: { approved: true } } });
  const { result } = await read();
  assert.equal(result.structuredContent.verified, true);
  assert.equal(result.structuredContent.subscription.id, id);
  assert.deepEqual(
    calls.map((c) => c.method),
    ["GET", "GET", "POST", "GET"],
  );
  assert.deepEqual(await calls[2].json(), input);
  assert.equal(calls[2].headers.get("x-renewalguard-approval"), "confirmed");
  assert.equal(calls[3].url, "http://127.0.0.1:3000/api/internal/subscriptions/" + id);
});

test("an approved patch sends its original snapshot and detects a mismatched read-back", async (t) => {
  const row = { ...input, id };
  const calls = simulate(
    t,
    ok(row),
    ok([department]),
    ok(row),
    ok([department]),
    ok({ ...row, amount: 40 }),
    ok(row),
  );
  const { read, send, call } = await session(t);
  call("update_subscription", { id, changes: { amount: 40 } });
  const prompt = await read();
  assert.equal(prompt.method, "elicitation/create");
  assert.match(prompt.params.message, /"from": 30/);
  assert.match(prompt.params.message, /"to": 40/);
  send({ id: prompt.id, result: { action: "accept", content: { approved: true } } });
  const { result } = await read();
  assert(result.isError);
  assert.match(result.content[0].text, /verification failed/);
  assert.deepEqual(
    calls.map((c) => c.method),
    ["GET", "GET", "GET", "GET", "PATCH", "GET"],
  );
  assert.deepEqual(await calls[4].json(), { expected: input, changes: { amount: 40 } });
});

test("invalid, sensitive and failed upstream responses produce safe tool errors", async (t) => {
  const { call, read } = await session(t);
  const calls = simulate(
    t,
    new Response("<html>private diagnostic</html>"),
    ok({ bad: true }),
    ok([{ ...department, departmentName: token }]),
    new Response("private diagnostic", { status: 500 }),
  );
  for (let i = 0; i < 5; i++) {
    call("get_departments", {});
    const { result } = await read();
    assert(result.isError);
    assert.doesNotMatch(result.content[0].text, /diagnostic|HTML|stack|node_modules/i);
  }
  assert.equal(calls.length, 5);
});

test("modern Codex confirmations are single-use and bound to the proposed update", async (t) => {
  const row = { ...input, id };
  const updated = { ...row, amount: 40 };
  const before = () => [ok(row), ok([department])];
  const calls = simulate(
    t,
    ...before(),
    ...before(),
    ...before(),
    ...before(),
    ok(updated),
    ok(updated),
  );
  const { read, send } = await session(t, true, true);
  let seq = 0;
  async function propose(amount: number, requestState?: string) {
    const params = {
      _meta: {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" },
        "io.modelcontextprotocol/clientCapabilities": { elicitation: { form: {} } },
      },
      name: "update_subscription",
      arguments: { id, changes: { amount } },
      ...(requestState
        ? {
            requestState,
            inputResponses: { confirmation: { action: "accept", content: { approved: true } } },
          }
        : {}),
    };
    send({ method: "tools/call", id: ++seq, params });
    return read();
  }
  const first = await propose(40);
  assert.equal(first.result?.resultType, "input_required", JSON.stringify(first.error));
  assert.equal(first.result.inputRequests.confirmation.method, "elicitation/create");
  assert((await propose(41, first.result.requestState)).result.isError);
  assert((await propose(40, first.result.requestState)).error);
  assert(calls.every((c) => c.method === "GET"));
  const second = await propose(40);
  const success = await propose(40, second.result.requestState);
  assert.equal(success.result.structuredContent.verified, true);
  assert.equal(success.result.structuredContent.subscription.amount, 40);
  assert((await propose(40, second.result.requestState)).error);
  assert.equal(calls.filter((c) => c.method === "PATCH").length, 1);
});
