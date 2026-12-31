-- Single workspace. Only the trusted server connection has access.
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 1 and 80),
  email text not null unique,
  workspace text not null,
  created_at timestamptz not null default now()
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 60)
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  vendor text not null check (length(trim(vendor)) between 1 and 100),
  category text not null check (length(trim(category)) between 1 and 60),
  department_id uuid not null references public.departments(id),
  owner text not null check (length(trim(owner)) between 1 and 100),
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'USD' check (currency in ('USD','EUR','GBP','CAD','AUD','INR','JPY')),
  billing_cycle text not null check (billing_cycle in ('Monthly','Quarterly','Annual')),
  renewal_date date not null,
  status text not null default 'Active' check (status in ('Active','Trial','Paused','Cancelled')),
  decision text not null default 'Review' check (decision in ('Keep','Review','Cancel')),
  notes text not null default '' check (length(notes) <= 3000),
  updated_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index subscriptions_renewal on public.subscriptions (status, renewal_date);
create index subscriptions_department on public.subscriptions (department_id);

-- Keep financial snapshots independent of the current row, including after deletion.
create table public.activity_logs (
  id bigint generated always as identity primary key,
  subscription_id uuid not null,
  subscription_name text not null,
  profile_id uuid not null references public.profiles(id),
  action text not null check (action in ('created','updated','deleted','decision')),
  decision text not null,
  amount numeric(14,2) not null,
  currency text not null,
  billing_cycle text not null,
  status text not null,
  created_at timestamptz not null default now()
);
create index activity_logs_recent on public.activity_logs (created_at desc, id desc);

create function public.log_subscription_change() returns trigger
language plpgsql set search_path = '' as $$
declare
  item public.subscriptions;
  event text;
begin
  if tg_op = 'DELETE' then
    item := old;
    event := 'deleted';
  else
    item := new;
    event := case when tg_op = 'INSERT' then 'created'
                  when old.decision <> new.decision then 'decision'
                  else 'updated' end;
  end if;
  insert into public.activity_logs
    (subscription_id, subscription_name, profile_id, action, decision,
     amount, currency, billing_cycle, status, created_at)
  values (item.id, item.name, item.updated_by, event, item.decision, item.amount,
          item.currency, item.billing_cycle, item.status,
          case when event = 'deleted' then now() else item.updated_at end);
  return null;
end $$;

create trigger subscription_activity after insert or update or delete on public.subscriptions
for each row execute function public.log_subscription_change();

alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.subscriptions enable row level security;
alter table public.activity_logs enable row level security;

insert into public.departments (name) values
  ('Engineering'), ('Marketing'), ('Sales'), ('Design'), ('Operations');

-- Initial workspace administrator. Edit in Settings after provisioning.
insert into public.profiles (full_name, email, workspace)
values ('Alex Morgan', 'alex@acme.com', 'Acme Inc.');
