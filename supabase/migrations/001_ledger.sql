-- Run once with the database migration account. The web service switches to a
-- no-login, non-owner role for every ledger read or write inside a transaction.
create schema if not exists cleardue;
do $$ begin
 if not exists(select 1 from pg_roles where rolname='cleardue_runtime') then
  create role cleardue_runtime nologin noinherit nobypassrls;
 end if;
 execute format('grant cleardue_runtime to %I',current_user);
end $$;
set search_path=cleardue,pg_catalog;
revoke all on schema cleardue from public;
grant usage on schema cleardue to cleardue_runtime;
create table accounts(id uuid primary key,email text unique not null,display_name text not null,password_hash text,provider_id uuid unique,created_at timestamptz default now());
create table sessions(token_hash text primary key,account_id uuid not null references accounts,expires timestamptz not null,active uuid);
create index sessions_expiry on sessions(expires);
create table throttle(bucket text primary key,count int not null,expires timestamptz not null);
create table organisations(id uuid primary key,settings jsonb not null,revision integer not null default 0);
create table memberships(tenant_id uuid references organisations,account_id uuid references accounts,role text not null check(role in ('Admin','Operator','Auditor')),primary key(tenant_id,account_id));
create index by_account on memberships(account_id);
create table invitations(token_hash text primary key,tenant_id uuid references organisations,email text not null,role text not null check(role in ('Operator','Auditor')),expires timestamptz not null);
create or replace function access_role(space uuid) returns text language sql stable security definer set search_path=pg_catalog,cleardue as $$
 select role from cleardue.memberships where tenant_id=space and account_id=nullif(current_setting('app.actor',true),'')::uuid and tenant_id=nullif(current_setting('app.space',true),'')::uuid
$$;
revoke all on function access_role(uuid) from public;
grant execute on function access_role(uuid) to cleardue_runtime;
alter table organisations enable row level security;
create policy view_space on organisations for select to cleardue_runtime using(access_role(id) is not null);
create policy change_space on organisations for update to cleardue_runtime using(access_role(id) in ('Admin','Operator'));
grant select,update(revision) on organisations to cleardue_runtime;
-- settings and invitations are administered only by the server after admin checks.
alter table memberships enable row level security;
alter table invitations enable row level security;
alter table accounts enable row level security;
alter table sessions enable row level security;
alter table throttle enable row level security;
create table customers(
 tenant_id uuid not null references organisations,id uuid not null,
 payload jsonb not null,primary key(tenant_id,id),check(id=(payload->>'id')::uuid));
create unique index customer_label on customers(tenant_id,lower(payload->>'name'));
create table invoices(
 tenant_id uuid not null,id uuid not null,payload jsonb not null,primary key(tenant_id,id),
 customer_id uuid generated always as ((payload->>'customerId')::uuid) stored not null,
 gross bigint generated always as ((payload->>'net')::bigint+(payload->>'tax')::bigint-(payload->>'discount')::bigint) stored not null,
 foreign key (tenant_id,customer_id) references customers(tenant_id,id),
 check(id=(payload->>'id')::uuid and gross>0));
create index customer_invoices on invoices(tenant_id,customer_id);
create unique index invoice_number on invoices(tenant_id,lower(payload->>'number'));
create table ledger_entries(
 tenant_id uuid not null,id uuid not null,payload jsonb not null,primary key(tenant_id,id),
 invoice_id uuid generated always as ((payload->>'invoiceId')::uuid) stored not null,
 amount bigint generated always as ((payload->>'amount')::bigint) stored not null,
 reverses uuid generated always as (nullif(payload->>'reverses','')::uuid) stored,
 foreign key(tenant_id,invoice_id) references invoices(tenant_id,id),
 foreign key(tenant_id,reverses) references ledger_entries(tenant_id,id),
 unique(tenant_id,reverses),
 check(id=(payload->>'id')::uuid and ((amount>0 and reverses is null) or (amount<0 and reverses is not null))));
create index invoice_entries on ledger_entries(tenant_id,invoice_id);
create unique index entry_reference on ledger_entries(tenant_id,lower(payload->>'reference')) where reverses is null;
create table blockers(
 tenant_id uuid not null,id uuid not null,payload jsonb not null,primary key(tenant_id,id),
 invoice_id uuid generated always as ((payload->>'invoiceId')::uuid) stored not null,
 unique(tenant_id,invoice_id),foreign key(tenant_id,invoice_id) references invoices(tenant_id,id),
 check(id=(payload->>'id')::uuid));
create table audit_events(tenant_id uuid not null references organisations,id uuid not null,payload jsonb not null,
 actor uuid not null references accounts, seq bigint generated always as identity,
 primary key(tenant_id,id),check(id=(payload->>'id')::uuid));
create index activity_order on audit_events(tenant_id,seq desc);
create table command_log(tenant_id uuid not null references organisations,id uuid not null,request_hash text not null,primary key(tenant_id,id));
do $$ declare t text; begin
 foreach t in array array['customers','invoices','ledger_entries','blockers','audit_events','command_log'] loop
  execute format('alter table %I enable row level security',t);
  execute format('alter table %I force row level security',t);
  execute format('create policy member_read on %I for select to cleardue_runtime using (access_role(tenant_id) is not null)',t);
  execute format('create policy member_write on %I for insert to cleardue_runtime with check (access_role(tenant_id) in (''Admin'',''Operator''))',t);
  execute format('grant select,insert on %I to cleardue_runtime',t);
  if t in ('invoices','customers','blockers') then
   execute format('grant update(payload) on %I to cleardue_runtime',t);
   execute format('create policy member_edit on %I for update to cleardue_runtime using (access_role(tenant_id) in (''Admin'',''Operator''))',t);
  end if;
 end loop;
end $$;
create function deny_change() returns trigger language plpgsql as $$ begin raise exception 'This record is append-only'; end $$;
create trigger audit_append before update or delete on audit_events for each row execute function deny_change();
create trigger ledger_append before update or delete on ledger_entries for each row execute function deny_change();
reset search_path;
