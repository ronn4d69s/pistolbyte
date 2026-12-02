-- Candidate only. Test in isolated dummy project before approval for Full project.
begin;
create table public.pb_lite_members (
 user_id uuid primary key references auth.users(id),
 enabled boolean not null default true
);
create table public.pb_lite_events (
 id uuid primary key,
 user_id uuid not null default auth.uid() references auth.users(id),
 robot_id text not null check (robot_id ~ '^R[1-4](PR|TC)[12]$'),
 before_pistol text not null,
 after_pistol text not null,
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
alter table public.pb_lite_members enable row level security;
alter table public.pb_lite_events enable row level security;
alter table public.pb_lite_actions enable row level security;
revoke all on public.pb_lite_members,public.pb_lite_events,public.pb_lite_actions from public,anon,authenticated;
grant select on public.pb_lite_members to authenticated;
grant select on public.pb_lite_events,public.pb_lite_actions to authenticated;
grant insert (id,robot_id,before_pistol,after_pistol,reason,operator_name,occurred_at) on public.pb_lite_events to authenticated;
grant insert (id,event_id,kind) on public.pb_lite_actions to authenticated;
create policy lite_member_self on public.pb_lite_members for select to authenticated using (user_id=(select auth.uid()));
create policy lite_event_read on public.pb_lite_events for select to authenticated using (user_id=(select auth.uid()) and exists(select 1 from public.pb_lite_members m where m.user_id=(select auth.uid()) and m.enabled));
create policy lite_event_insert on public.pb_lite_events for insert to authenticated with check (user_id=(select auth.uid()) and exists(select 1 from public.pb_lite_members m where m.user_id=(select auth.uid()) and m.enabled));
create policy lite_action_read on public.pb_lite_actions for select to authenticated using (user_id=(select auth.uid()) and exists(select 1 from public.pb_lite_events e where e.id=event_id and e.user_id=(select auth.uid())));
create policy lite_action_insert on public.pb_lite_actions for insert to authenticated with check (user_id=(select auth.uid()) and exists(select 1 from public.pb_lite_events e where e.id=event_id and e.user_id=(select auth.uid())));
create index pb_lite_events_owner_time on public.pb_lite_events(user_id,occurred_at,id);
create index pb_lite_actions_event_time on public.pb_lite_actions(event_id,received_at,id);
commit;
