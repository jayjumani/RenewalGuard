import { z } from "zod";
import {
  profileSchema,
  subscriptionSchema,
  type Activity,
  type Department,
  type Profile,
  type Subscription,
  type SubscriptionInput,
} from "../lib/model";
import { calculateOverview, calculateRenewalSummary } from "../lib/metrics";
import { query } from "./database";
import { subscriptionFilters, type SubscriptionFilters } from "./filters";

const fields =
  'id, name, vendor, category, department_id as "departmentId", owner, amount::float8 as amount, currency, billing_cycle as "billingCycle", renewal_date::text as "renewalDate", status, decision, notes';
const admin = "(select id from profiles order by created_at limit 1)";

function values(input: SubscriptionInput) {
  const s = subscriptionSchema.parse(input);
  return [
    s.name,
    s.vendor,
    s.category,
    s.departmentId,
    s.owner,
    s.amount,
    s.currency,
    s.billingCycle,
    s.renewalDate,
    s.status,
    s.decision,
    s.notes,
  ];
}

export type SubscriptionPage = {
  items: Subscription[];
  total: number;
  page: number;
  pageSize: number;
};

// The workspace needs the complete list for its existing calculations. Passing
// a filter object (even {}) always requests a bounded page, including its total.
export function listSubscriptions(): Promise<Subscription[]>;
export function listSubscriptions(input: SubscriptionFilters): Promise<SubscriptionPage>;
export async function listSubscriptions(input?: SubscriptionFilters) {
  if (input === undefined) {
    return query<Subscription>("select " + fields + " from subscriptions order by lower(name), id");
  }

  const filters = subscriptionFilters.parse(input);
  const { page, pageSize } = filters;
  const params: string[] = [];
  const bind = (value: string) => "$" + params.push(value);
  const predicates: string[] = [];
  // Literal substring search keeps % and _ in vendor names meaningful.
  if (filters.search) {
    const term = bind(filters.search);
    predicates.push(
      `(strpos(lower(name), lower(${term})) > 0 or strpos(lower(vendor), lower(${term})) > 0)`,
    );
  }
  if (filters.name) predicates.push(`strpos(lower(name), lower(${bind(filters.name)})) > 0`);
  if (filters.vendor) predicates.push(`strpos(lower(vendor), lower(${bind(filters.vendor)})) > 0`);
  if (filters.departmentId) predicates.push("department_id = " + bind(filters.departmentId));
  if (filters.department) {
    predicates.push(
      `department_id in (select id from departments where lower(name) = lower(${bind(filters.department)}))`,
    );
  }
  if (filters.status) predicates.push("status = " + bind(filters.status));
  if (filters.decision) predicates.push("decision = " + bind(filters.decision));

  const where = predicates.length ? " where " + predicates.join(" and ") : "";
  const sort = filters.sortBy === "renewalDate" ? "renewal_date" : "lower(name)";
  const direction = filters.sortOrder === "asc" ? "asc" : "desc";
  const [items, [count]] = await Promise.all([
    query<Subscription>(
      `select ${fields} from subscriptions${where} order by ${sort} ${direction}, id
       limit $${params.length + 1} offset $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    ),
    query<{ total: number }>(`select count(*)::int as total from subscriptions${where}`, params),
  ]);
  return { items, total: count.total, page, pageSize };
}

export async function getSubscription(id: string) {
  const [subscription] = await query<Subscription>(
    "select " + fields + " from subscriptions where id=$1",
    [z.uuid().parse(id)],
  );
  return subscription ?? null;
}

export async function createSubscription(input: SubscriptionInput) {
  const [subscription] = await query<Subscription>(
    "insert into subscriptions (name, vendor, category, department_id, owner, amount, currency, billing_cycle, renewal_date, status, decision, notes, updated_by) " +
      "values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12," +
      admin +
      ") returning " +
      fields,
    values(input),
  );
  return subscription;
}

export class MissingSubscription extends Error {}
export class StaleSubscription extends Error {}

export async function updateSubscription(
  id: string,
  input: SubscriptionInput,
  expected?: SubscriptionInput,
) {
  // An MCP approval can take time. Compare the approved snapshot in the same
  // statement as the write so a newer edit can never be overwritten.
  const guard = expected
    ? " and (name,vendor,category,department_id,owner,amount,currency,billing_cycle,renewal_date,status,decision,notes)" +
      " = ($14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)"
    : "";
  const [subscription] = await query<Subscription>(
    "update subscriptions set (name,vendor,category,department_id,owner,amount,currency,billing_cycle,renewal_date,status,decision,notes) " +
      "= ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12), updated_at=now(), updated_by=" +
      admin +
      " where id=$13" +
      guard +
      " returning " +
      fields,
    [...values(input), z.uuid().parse(id), ...(expected ? values(expected) : [])],
  );
  if (!subscription && expected) throw new StaleSubscription();
  if (!subscription) throw new MissingSubscription();
  return subscription;
}

export async function deleteSubscription(id: string) {
  const [deleted] = await query<{ id: string }>("delete from subscriptions where id=$1 returning id", [
    z.uuid().parse(id),
  ]);
  if (!deleted) throw new MissingSubscription();
  return deleted;
}

export async function getRenewalSummary(today?: string, days?: number) {
  return calculateRenewalSummary(await listSubscriptions(), today, days);
}

export function listDepartments() {
  return query<Department>("select id,name from departments order by name");
}

export async function updateProfile(input: Profile) {
  const profile = profileSchema.parse(input);
  await query("update profiles set full_name=$1, email=$2, workspace=$3 where id=" + admin, [
    profile.fullName,
    profile.email,
    profile.workspace,
  ]);
}

// The trend calculation requires the full event stream. History requests
// can narrow this same query to recent events for one subscription.
export function listActivityLogs(subscriptionId?: string, limit?: number) {
  const params: (string | number)[] = [];
  const where = subscriptionId ? " where a.subscription_id = $" + params.push(subscriptionId) : "";
  const bound = limit !== undefined ? " limit $" + params.push(limit) : "";
  return query<Activity>(
    `select a.id::text, a.subscription_id as "subscriptionId", a.subscription_name as name,
            a.action, a.decision, a.amount::float8 as amount, a.currency,
            a.billing_cycle as "billingCycle", a.status, p.full_name as actor,
            to_char(a.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt"
       from activity_logs a join profiles p on p.id = a.profile_id${where}
      order by a.created_at desc, a.id desc${bound}`,
    params,
  );
}

export async function getOverviewData() {
  const [subscriptions, departments, activity] = await Promise.all([
    listSubscriptions(),
    listDepartments(),
    listActivityLogs(),
  ]);
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const overview = calculateOverview(subscriptions, departments, activity, today);
  return { now, today, subscriptions, departments, activity, overview };
}

export async function getWorkspace() {
  const [data, [profile]] = await Promise.all([
    getOverviewData(),
    query<Profile>('select full_name as "fullName",email,workspace from profiles where id=' + admin),
  ]);
  return { ...data, profile };
}

export type Workspace = Awaited<ReturnType<typeof getWorkspace>>;
