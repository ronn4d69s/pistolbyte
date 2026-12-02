-- Candidate only. Test in isolated dummy project before approval for Full project.
begin;
create table public.pb_lite_events (
 id uuid primary key,
 user_id uuid not null default auth.uid() references auth.users(id),
 robot_id text not null check (robot_id ~ '^R[1-4](PR|TC)[12]$'),
 before_pistol text not null check (before_pistol ~ '^([1-9]|[12][0-9]|30|Ny)$'),
 after_pistol text not null check (after_pistol ~ '^([1-9]|[12][0-9]|30|Ny)$'),
 reason text not null check (reason in ('Läck','Dropp','Nål','Stopp','Övrigt')),
 operator_name text not null check (length(trim(operator_name)) > 0),
 occurred_at timestamptz not null,
 received_at timestamptz not null default now()
);
create table public.pb_lite_actions (
 id uuid primary key,
 event_id uuid not null references public.pb_lite_events(id),
 user_id uuid not null default auth.uid() references auth.users(id),
 kind text not null check (kind in ('void','transfer','untransfer')),
 received_at timestamptz not null default now()
);
alter table public.pb_lite_events enable row level security;
alter table public.pb_lite_actions enable row level security;
revoke all on public.pb_lite_events,public.pb_lite_actions from public,anon,authenticated;
grant select on public.pb_lite_events,public.pb_lite_actions to authenticated;
grant insert (id,robot_id,before_pistol,after_pistol,reason,operator_name,occurred_at) on public.pb_lite_events to authenticated;
grant insert (id,event_id,kind) on public.pb_lite_actions to authenticated;
create policy lite_event_read on public.pb_lite_events for select to authenticated using (((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_event_insert on public.pb_lite_events for insert to authenticated with check (user_id=(select auth.uid()) and ((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_action_read on public.pb_lite_actions for select to authenticated using (((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_action_insert on public.pb_lite_actions for insert to authenticated with check (user_id=(select auth.uid()) and ((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false') and exists(select 1 from public.pb_lite_events e where e.id=event_id));
create index pb_lite_events_shared_time on public.pb_lite_events(occurred_at,id);
create index pb_lite_actions_event_time on public.pb_lite_actions(event_id,received_at,id);
-- A void is terminal even if another client submits a stale action.
create unique index pb_lite_one_void on public.pb_lite_actions(event_id) where kind='void';
create function public.pb_lite_guard_action() returns trigger
language plpgsql security invoker set search_path = '' as $guard$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.event_id::text,0));
  if exists(select 1 from public.pb_lite_actions where event_id=new.event_id and kind='void') then
    raise exception 'Exchange already cancelled' using errcode='23514';
  end if;
  new.received_at=pg_catalog.clock_timestamp();
  return new;
end;
$guard$;
revoke all on function public.pb_lite_guard_action() from public,anon,authenticated;
create trigger pb_lite_guard_action before insert on public.pb_lite_actions
for each row execute function public.pb_lite_guard_action();
commit;
),
 after_pistol text not null check (after_pistol ~ '^([1-9]|[12][0-9]|30|Ny)$'),
 reason text not null,
 operator_name text not null check (length(trim(operator_name)) > 0),
 occurred_at timestamptz not null,
 received_at timestamptz not null default now()
);
create table public.pb_lite_actions (
 id uuid primary key,
 event_id uuid not null references public.pb_lite_events(id),
 user_id uuid not null default auth.uid() references auth.users(id),
 kind text not null check (kind in ('void','transfer','untransfer')),
 received_at timestamptz not null default now()
);
alter table public.pb_lite_events enable row level security;
alter table public.pb_lite_actions enable row level security;
revoke all on public.pb_lite_events,public.pb_lite_actions from public,anon,authenticated;
grant select on public.pb_lite_events,public.pb_lite_actions to authenticated;
grant insert (id,robot_id,before_pistol,after_pistol,reason,operator_name,occurred_at) on public.pb_lite_events to authenticated;
grant insert (id,event_id,kind) on public.pb_lite_actions to authenticated;
create policy lite_event_read on public.pb_lite_events for select to authenticated using (((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_event_insert on public.pb_lite_events for insert to authenticated with check (user_id=(select auth.uid()) and ((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_action_read on public.pb_lite_actions for select to authenticated using (((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_action_insert on public.pb_lite_actions for insert to authenticated with check (user_id=(select auth.uid()) and ((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false') and exists(select 1 from public.pb_lite_events e where e.id=event_id));
create index pb_lite_events_shared_time on public.pb_lite_events(occurred_at,id);
create index pb_lite_actions_event_time on public.pb_lite_actions(event_id,received_at,id);
-- A void is terminal even if another client submits a stale action.
create unique index pb_lite_one_void on public.pb_lite_actions(event_id) where kind='void';
create function public.pb_lite_guard_action() returns trigger
language plpgsql security invoker set search_path = '' as $guard$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.event_id::text,0));
  if exists(select 1 from public.pb_lite_actions where event_id=new.event_id and kind='void') then
    raise exception 'Exchange already cancelled' using errcode='23514';
  end if;
  new.received_at=pg_catalog.clock_timestamp();
  return new;
end;
$guard$;
revoke all on function public.pb_lite_guard_action() from public,anon,authenticated;
create trigger pb_lite_guard_action before insert on public.pb_lite_actions
for each row execute function public.pb_lite_guard_action();
commit;
),
 reason text not null,
 operator_name text not null check (length(trim(operator_name)) > 0),
 occurred_at timestamptz not null,
 received_at timestamptz not null default now()
);
create table public.pb_lite_actions (
 id uuid primary key,
 event_id uuid not null references public.pb_lite_events(id),
 user_id uuid not null default auth.uid() references auth.users(id),
 kind text not null check (kind in ('void','transfer','untransfer')),
 received_at timestamptz not null default now()
);
alter table public.pb_lite_events enable row level security;
alter table public.pb_lite_actions enable row level security;
revoke all on public.pb_lite_events,public.pb_lite_actions from public,anon,authenticated;
grant select on public.pb_lite_events,public.pb_lite_actions to authenticated;
grant insert (id,robot_id,before_pistol,after_pistol,reason,operator_name,occurred_at) on public.pb_lite_events to authenticated;
grant insert (id,event_id,kind) on public.pb_lite_actions to authenticated;
create policy lite_event_read on public.pb_lite_events for select to authenticated using (((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_event_insert on public.pb_lite_events for insert to authenticated with check (user_id=(select auth.uid()) and ((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_action_read on public.pb_lite_actions for select to authenticated using (((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_action_insert on public.pb_lite_actions for insert to authenticated with check (user_id=(select auth.uid()) and ((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false') and exists(select 1 from public.pb_lite_events e where e.id=event_id));
create index pb_lite_events_shared_time on public.pb_lite_events(occurred_at,id);
create index pb_lite_actions_event_time on public.pb_lite_actions(event_id,received_at,id);
-- A void is terminal even if another client submits a stale action.
create unique index pb_lite_one_void on public.pb_lite_actions(event_id) where kind='void';
create function public.pb_lite_guard_action() returns trigger
language plpgsql security invoker set search_path = '' as $guard$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.event_id::text,0));
  if exists(select 1 from public.pb_lite_actions where event_id=new.event_id and kind='void') then
    raise exception 'Exchange already cancelled' using errcode='23514';
  end if;
  new.received_at=pg_catalog.clock_timestamp();
  return new;
end;
$guard$;
revoke all on function public.pb_lite_guard_action() from public,anon,authenticated;
create trigger pb_lite_guard_action before insert on public.pb_lite_actions
for each row execute function public.pb_lite_guard_action();
commit;
),
 after_pistol text not null check (after_pistol ~ '^([1-9]|[12][0-9]|30|Ny)$'),
 reason text not null,
 operator_name text not null check (length(trim(operator_name)) > 0),
 occurred_at timestamptz not null,
 received_at timestamptz not null default now()
);
create table public.pb_lite_actions (
 id uuid primary key,
 event_id uuid not null references public.pb_lite_events(id),
 user_id uuid not null default auth.uid() references auth.users(id),
 kind text not null check (kind in ('void','transfer','untransfer')),
 received_at timestamptz not null default now()
);
alter table public.pb_lite_events enable row level security;
alter table public.pb_lite_actions enable row level security;
revoke all on public.pb_lite_events,public.pb_lite_actions from public,anon,authenticated;
grant select on public.pb_lite_events,public.pb_lite_actions to authenticated;
grant insert (id,robot_id,before_pistol,after_pistol,reason,operator_name,occurred_at) on public.pb_lite_events to authenticated;
grant insert (id,event_id,kind) on public.pb_lite_actions to authenticated;
create policy lite_event_read on public.pb_lite_events for select to authenticated using (((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_event_insert on public.pb_lite_events for insert to authenticated with check (user_id=(select auth.uid()) and ((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_action_read on public.pb_lite_actions for select to authenticated using (((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false'));
create policy lite_action_insert on public.pb_lite_actions for insert to authenticated with check (user_id=(select auth.uid()) and ((select auth.uid()) is not null and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false') and exists(select 1 from public.pb_lite_events e where e.id=event_id));
create index pb_lite_events_shared_time on public.pb_lite_events(occurred_at,id);
create index pb_lite_actions_event_time on public.pb_lite_actions(event_id,received_at,id);
-- A void is terminal even if another client submits a stale action.
create unique index pb_lite_one_void on public.pb_lite_actions(event_id) where kind='void';
create function public.pb_lite_guard_action() returns trigger
language plpgsql security invoker set search_path = '' as $guard$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.event_id::text,0));
  if exists(select 1 from public.pb_lite_actions where event_id=new.event_id and kind='void') then
    raise exception 'Exchange already cancelled' using errcode='23514';
  end if;
  new.received_at=pg_catalog.clock_timestamp();
  return new;
end;
$guard$;
revoke all on function public.pb_lite_guard_action() from public,anon,authenticated;
create trigger pb_lite_guard_action before insert on public.pb_lite_actions
for each row execute function public.pb_lite_guard_action();
commit;
