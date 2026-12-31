import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, beforeEach, after } from "node:test";
import { GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS } from "../src/app/api/internal/[...path]/route";
import { internalRequest } from "../src/server/internal-http";
import { closeDatabase } from "../src/server/database";
import { createSubscription, listSubscriptions } from "../src/server/subscriptions";

// node --test isolates this file in its own process. Never load the developer's
// database, credentials or token into these handler tests.
delete process.env.DATABASE_URL;
const directory = mkdtempSync(join(tmpdir(), "renewalguard-http-"));
process.env.RENEWALGUARD_DATA_DIR = directory;
const token = randomBytes(32).toString("hex");
const auth = { authorization: "Bearer " + token };
beforeEach(() => {
  Object.assign(process.env, { NODE_ENV: "development", RENEWALGUARD_BRIDGE_TOKEN: token });
});
after(async () => {
  await closeDatabase();
  rmSync(directory, { recursive: true, force: true });
});

const methods = { GET, POST, PUT, DELETE, PATCH, HEAD, OPTIONS };
async function request(
  path: string,
  status: number,
  headers: Record<string, string> = auth,
  method: keyof typeof methods = "GET",
  payload?: unknown,
) {
  const req = new Request("http://127.0.0.1:3000/api/internal/" + path, {
    headers,
    method,
    body: JSON.stringify(payload),
  });
  const res = await methods[method](req, {
    params: Promise.resolve({ path: path.split("?")[0].split("/") }),
  });
  assert.equal(res.status, status, path);
  assert.match(res.headers.get("cache-control")!, /no-store/);
  assert.match(res.headers.get("content-type")!, /application\/json/);
  if (status === 401) assert.equal(res.headers.get("www-authenticate"), "Bearer");
  const text = await res.text();
  assert.ok(!text.includes(token));
  const body = JSON.parse(text);
  assert.equal(body.ok, status === 200);
  if (!body.ok) {
    assert.equal(typeof body.error.code, "string");
    assert.equal(typeof body.error.message, "string");
    assert.equal("data" in body, false);
  }
  return body.data;
}

test("requires a configured, matching bearer header before request validation", async () => {
  for (const path of [
    "dashboard",
    "subscriptions",
    "subscriptions/" + randomUUID(),
    "renewals",
    "departments",
    "activity",
  ]) {
    await request(path, 401, {});
    await request(path, 401, { authorization: "Bearer " + randomBytes(32).toString("hex") });
  }
  await request("subscriptions?page=0", 401, { authorization: "Basic " + token });
  await request("dashboard?token=" + token, 401, {});
  await request("dashboard", 401, { authorization: "Bearer " + token + ", Bearer " + token });
  delete process.env.RENEWALGUARD_BRIDGE_TOKEN;
  await request("dashboard", 401);
  process.env.RENEWALGUARD_BRIDGE_TOKEN = "short";
  await request("dashboard", 401, { authorization: "Bearer short" });
});

test("denies production, non-local traffic, proxy chains and browser origins", async () => {
  const rejectedHeaders: Record<string, string>[] = [
    { host: "other.example" },
    { "x-forwarded-host": "localhost.example" },
    { "x-forwarded-for": "192.0.2.1" },
    { "x-forwarded-for": "127.0.0.1, 127.0.0.1" },
    { "x-real-ip": "192.0.2.1" },
    { forwarded: "for=192.0.2.1" },
    { origin: "http://localhost:3000" },
  ];
  for (const headers of rejectedHeaders) await request("dashboard", 404, { ...auth, ...headers });
  const remote = await internalRequest(
    new Request("http://example.org/api/internal/dashboard", { headers: auth }),
    ["GET"],
    async () => assert.fail(),
  );
  assert.equal(remote.status, 404);
  Object.assign(process.env, { NODE_ENV: "production" });
  await request("dashboard", 404);
});

test("rejects invalid, duplicate and unsupported inputs and unknown routes", async () => {
  for (const path of [
    "dashboard?days=3",
    "departments?token=test",
    "subscriptions/invalid",
    "subscriptions/" + randomUUID() + "?page=1",
    "subscriptions?search=%20",
    "subscriptions?name=%00",
    "subscriptions?vendor=" + "a".repeat(101),
    "subscriptions?departmentId=bad",
    "subscriptions?status=Unknown",
    "subscriptions?decision=Deleted",
    "subscriptions?sortBy=owner",
    "subscriptions?sortOrder=up",
    "subscriptions?pageSize=101",
    "subscriptions?page=0",
    "subscriptions?page=3.1",
    "subscriptions?page=1&page=2",
    "subscriptions?unknown=true",
    "activity?subscriptionId=bad",
    "activity?limit=0",
    "activity?limit=101",
    "renewals?days=-1",
    "renewals?days=366",
    "renewals?days=1e2",
    "renewals?days=",
  ])
    await request(path, 400);
  await request("subscriptions/" + randomUUID(), 404);
  await request("subscriptions/one/two", 404);
  await request("unlisted", 404);
});

test("only allowlisted methods are supported and errors never return private details", async () => {
  for (const method of ["POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"] as const) {
    await request("dashboard", 405, auth, method);
  }
  await request("subscriptions", 405, auth, "DELETE");
  await request("subscriptions/" + randomUUID(), 405, auth, "DELETE");
  const response = await internalRequest(
    new Request("http://localhost:3000/api/internal/dashboard", { headers: auth }),
    ["GET"],
    async () => {
      throw new Error("database connection failed: private diagnostic");
    },
  );
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {
    ok: false,
    error: { code: "INTERNAL_ERROR", message: "Unable to complete the request." },
  });
});

test("all six authorized endpoints return current data without changing activity", async () => {
  const dashboard = await request("dashboard", 200, { ...auth, "x-forwarded-for": "127.0.0.1" });
  assert.equal(dashboard.activeSubscriptions, 32);
  assert.equal(dashboard.spendingTrends.length, 12);
  assert.equal(dashboard.upcomingRenewals, 8);
  assert.equal("profile" in dashboard, false);
  const page = await request("subscriptions", 200);
  assert.equal(page.total, 34);
  assert.equal(page.page, 1);
  assert.equal(page.items.length, 25);
  const filtered = await request(
    "subscriptions?search=slack&status=Active&decision=Review&department=Operations&sortBy=renewalDate&sortOrder=desc&pageSize=2",
    200,
  );
  assert.equal(filtered.total, 1);
  const item = await request("subscriptions/" + filtered.items[0].id, 200);
  assert.equal(item.name, "Slack");
  assert.equal((await request("renewals?days=30", 200)).items[0].id, item.id);
  assert.equal((await request("departments", 200)).length, 5);
  const recent = await request("activity?limit=1&subscriptionId=" + item.id, 200);
  assert.equal(recent.length, 1);
  assert.equal(recent[0].name, item.name);
  assert.equal((await request("activity?limit=100", 200)).length, 48);
});

test("handler reads a service write after reopening an isolated persistent database", async () => {
  const [sample] = await listSubscriptions();
  const created = await createSubscription({ ...sample, name: "Persistence fixture" });
  await closeDatabase();
  assert.deepEqual(await request("subscriptions/" + created.id, 200), created);
  const activity = await request("activity?subscriptionId=" + created.id, 200);
  assert.equal(activity[0].action, "created");
});

test("authorized writes validate input, preserve concurrent edits and persist a single event per change", async () => {
  const [sample] = await listSubscriptions();
  const input = { ...sample, name: "Temporary API fixture", amount: 15 };
  const { id, ...fields } = input;
  const headers = {
    ...auth,
    "content-type": "application/json",
    "x-renewalguard-approval": "confirmed",
  };
  await request("subscriptions", 401, {}, "POST", fields);
  await request("subscriptions", 403, auth, "POST", fields);
  await request("subscriptions/" + id, 403, auth, "PATCH", {});
  await request("subscriptions", 400, headers, "POST", input);
  await request("subscriptions", 400, headers, "POST", { ...fields, departmentId: randomUUID() });
  await request("subscriptions", 400, headers, "POST", { ...fields, amount: -1 });
  await request("subscriptions", 400, headers, "POST", { ...fields, name: "" });
  await request("subscriptions", 400, headers, "POST", { ...fields, approved: true });
  await request("subscriptions?upsert=yes", 400, headers, "POST", fields);
  const saved = await request("subscriptions", 200, headers, "POST", fields);
  const path = "subscriptions/" + saved.id;
  assert.deepEqual(await request(path, 200), saved);
  for (const changes of [{}, { extra: "bad" }, { id }, { amount: -1 }]) {
    await request(path, 400, headers, "PATCH", { expected: fields, changes });
  }
  const patch = { expected: fields, changes: { amount: 25 } };
  const updated = await request(path, 200, headers, "PATCH", patch);
  assert.deepEqual(updated, { ...saved, amount: 25 });
  await request(path, 409, headers, "PATCH", { ...patch, changes: { name: "Stale change" } });
  await closeDatabase();
  assert.deepEqual(await request(path, 200), updated);
  const logs = await request("activity?subscriptionId=" + saved.id, 200);
  assert.deepEqual(
    logs.map((log: { action: string }) => log.action),
    ["updated", "created"],
  );
});
