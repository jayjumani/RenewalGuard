-- Only the trusted PostgreSQL connection may handle approval challenges.
-- No subscription data, prompts, credentials or client sessions are stored.
create schema renewalguard_mcp;
revoke all on schema renewalguard_mcp from public;
create table renewalguard_mcp.approvals (
  id uuid primary key,
  digest text not null check (length(digest) = 64),
  kind text not null check (kind in ('continuation', 'form')),
  accepted boolean,
  expires_at timestamptz not null default (now() + interval '2 minutes')
);
alter table renewalguard_mcp.approvals enable row level security;
revoke all on renewalguard_mcp.approvals from public;
create index approvals_expiry on renewalguard_mcp.approvals(expires_at);
