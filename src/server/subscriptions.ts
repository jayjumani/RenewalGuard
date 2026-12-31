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

export function listSubscriptions() {
  return query<Subscription>("select " + fields + " from subscriptions order by lower(name), id");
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

export async function updateSubscription(id: string, input: SubscriptionInput) {
  const [subscription] = await query<Subscription>(
    "update subscriptions set (name,vendor,category,department_id,owner,amount,currency,billing_cycle,renewal_date,status,decision,notes) " +
      "= ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12), updated_at=now(), updated_by=" +
      admin +
      " where id=$13 returning " +
      fields,
    [...values(input), z.uuid().parse(id)],
  );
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

export async function getWorkspace() {
  const [subscriptions, departments, [profile], activity] = await Promise.all([
    listSubscriptions(),
    listDepartments(),
    query<Profile>('select full_name as "fullName",email,workspace from profiles where id=' + admin),
    query<Activity>(
      'select a.id::text, subscription_id as "subscriptionId", subscription_name as name, ' +
        'action, decision, amount::float8 as amount, currency, billing_cycle as "billingCycle", status, ' +
        'p.full_name as actor, to_char(a.created_at at time zone \'UTC\', \'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"\') as "createdAt" ' +
        "from activity_logs a join profiles p on p.id=a.profile_id order by a.created_at desc, a.id desc",
    ),
  ]);
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const overview = calculateOverview(subscriptions, departments, activity, today);
  return { now, today, subscriptions, departments, profile, activity, overview };
}

export type Workspace = Awaited<ReturnType<typeof getWorkspace>>;
