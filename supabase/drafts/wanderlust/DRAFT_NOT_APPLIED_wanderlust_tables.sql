-- DRAFT. NOT APPLIED.
-- Do not move this file into supabase/migrations.
-- Do not run it with supabase db push, supabase db reset, or scripts/test-rls.sh.
-- Those tools only read supabase/migrations. This file is a proposal.
-- It does not alter Company tables, functions, policies, or auth triggers.
-- Every new table is prefixed wanderlust_.
-- No emails, names, or secrets belong in this file.
-- Ages are 16 and up. There is no under-16 path in this draft.

-- After you choose to apply it, add the first admin yourself. Example shape only:
--   insert into public.wanderlust_members (user_id, role)
--   values ('00000000-0000-4000-8000-000000000000', 'admin');
-- Replace that uuid with a real auth.users id. Do not store an email here.

create table public.wanderlust_tables (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  capacity integer not null,
  age_band text not null default '16_plus',
  status text not null default 'scheduled',
  created_at timestamptz not null default now(),
  constraint wanderlust_tables_title_len check (char_length(btrim(title)) between 1 and 80),
  constraint wanderlust_tables_capacity check (capacity between 1 and 12),
  constraint wanderlust_tables_age check (age_band = '16_plus'),
  constraint wanderlust_tables_status check (status in ('scheduled', 'cancelled')),
  constraint wanderlust_tables_window check (ends_at > starts_at)
);

comment on table public.wanderlust_tables is
  'DRAFT. Wanderlust tables. Public rows are date, time, and seat counts. No Company data.';

create table public.wanderlust_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'player',
  created_at timestamptz not null default now(),
  constraint wanderlust_members_role check (role in ('player', 'dm', 'admin'))
);

comment on table public.wanderlust_members is
  'DRAFT. Wanderlust roles. Separate from the Company app role. A claim inserts player. Admin and DM rows are added in SQL.';

create table public.wanderlust_claims (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.wanderlust_tables (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'claimed',
  age_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  released_at timestamptz,
  constraint wanderlust_claims_status check (status in ('claimed', 'cancelled')),
  constraint wanderlust_claims_age check (status <> 'claimed' or age_confirmed_at is not null)
);

comment on table public.wanderlust_claims is
  'DRAFT. One active seat per person per table. Stores the auth user id only. No name.';

create unique index wanderlust_claims_one_active
  on public.wanderlust_claims (table_id, user_id)
  where status = 'claimed';

create index wanderlust_tables_starts_at_idx on public.wanderlust_tables (starts_at);

create index wanderlust_claims_open_idx
  on public.wanderlust_claims (table_id)
  where status = 'claimed';

-- Placeholder rows. No people. Inserted before row security so a later apply does not need an insert policy.
-- The app sample holds extra seats in memory. Those holds are not rows here.
insert into public.wanderlust_tables (id, title, starts_at, ends_at, capacity, status)
values
  ('00000000-0000-4000-8000-0000000000a1', 'Placeholder table A', '2027-01-09 16:00:00+00', '2027-01-09 19:00:00+00', 5, 'scheduled'),
  ('00000000-0000-4000-8000-0000000000a2', 'Placeholder table B', '2027-01-09 21:00:00+00', '2027-01-10 00:00:00+00', 4, 'scheduled'),
  ('00000000-0000-4000-8000-0000000000a3', 'Placeholder table C', '2027-01-17 01:00:00+00', '2027-01-17 04:00:00+00', 6, 'scheduled'),
  ('00000000-0000-4000-8000-0000000000a4', 'Placeholder table D', '2027-01-23 16:00:00+00', '2027-01-23 19:00:00+00', 5, 'cancelled'),
  ('00000000-0000-4000-8000-0000000000a5', 'Placeholder table E', '2026-12-05 16:00:00+00', '2026-12-05 19:00:00+00', 5, 'scheduled')
on conflict (id) do nothing;

create or replace function public.wanderlust_is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.wanderlust_members m
    where m.user_id = (select auth.uid())
      and m.role in ('dm', 'admin')
  );
$$;

comment on function public.wanderlust_is_staff() is
  'DRAFT. True when the signed-in user is a Wanderlust DM or admin. Does not read Company roles.';

alter table public.wanderlust_tables enable row level security;
alter table public.wanderlust_members enable row level security;
alter table public.wanderlust_claims enable row level security;

alter table public.wanderlust_tables force row level security;
alter table public.wanderlust_members force row level security;
alter table public.wanderlust_claims force row level security;

create policy wanderlust_tables_select_scheduled
  on public.wanderlust_tables
  for select
  to anon, authenticated
  using (status = 'scheduled');

create policy wanderlust_tables_select_staff
  on public.wanderlust_tables
  for select
  to authenticated
  using (public.wanderlust_is_staff());

create policy wanderlust_members_select
  on public.wanderlust_members
  for select
  to authenticated
  using (user_id = (select auth.uid()) or public.wanderlust_is_staff());

create policy wanderlust_claims_select
  on public.wanderlust_claims
  for select
  to authenticated
  using (user_id = (select auth.uid()) or public.wanderlust_is_staff());

revoke all on table public.wanderlust_tables from public, anon, authenticated;
revoke all on table public.wanderlust_members from public, anon, authenticated;
revoke all on table public.wanderlust_claims from public, anon, authenticated;

grant select on table public.wanderlust_tables to anon, authenticated;
grant select on table public.wanderlust_members to authenticated;
grant select on table public.wanderlust_claims to authenticated;

-- Seat counts only. No user ids.
create or replace function public.wanderlust_public_schedule()
returns table (
  id uuid,
  title text,
  starts_at timestamptz,
  ends_at timestamptz,
  capacity integer,
  seats_left integer
)
language sql
stable
security definer
set search_path = public
as $$
  select
    t.id,
    t.title,
    t.starts_at,
    t.ends_at,
    t.capacity,
    greatest(
      0,
      t.capacity - (
        select count(*)::integer
        from public.wanderlust_claims c
        where c.table_id = t.id
          and c.status = 'claimed'
      )
    ) as seats_left
  from public.wanderlust_tables t
  where t.status = 'scheduled'
    and t.starts_at > now()
  order by t.starts_at;
$$;

create or replace function public.wanderlust_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role
  from public.wanderlust_members m
  where m.user_id = (select auth.uid());
$$;

create or replace function public.wanderlust_staff_schedule()
returns table (
  id uuid,
  title text,
  starts_at timestamptz,
  ends_at timestamptz,
  capacity integer,
  status text,
  seats_left integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to claim a seat.';
  end if;
  if not public.wanderlust_is_staff() then
    raise exception 'A DM or admin role on this draft is required.';
  end if;
  return query
  select
    t.id,
    t.title,
    t.starts_at,
    t.ends_at,
    t.capacity,
    t.status,
    greatest(
      0,
      t.capacity - (
        select count(*)::integer
        from public.wanderlust_claims c
        where c.table_id = t.id
          and c.status = 'claimed'
      )
    ) as seats_left
  from public.wanderlust_tables t
  order by t.starts_at;
end;
$$;

create or replace function public.wanderlust_claim_seat(p_table_id uuid, p_age_confirmed boolean)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_capacity integer;
  v_status text;
  v_starts timestamptz;
  v_taken integer;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Sign in to claim a seat.';
  end if;
  if p_age_confirmed is not true then
    raise exception 'Confirm you are 16 or older.';
  end if;

  select t.capacity, t.status, t.starts_at
    into v_capacity, v_status, v_starts
  from public.wanderlust_tables t
  where t.id = p_table_id
  for update;

  if not found then
    raise exception 'That table is not listed.';
  end if;
  if v_status <> 'scheduled' then
    raise exception 'That table is not open.';
  end if;
  if v_starts <= now() then
    raise exception 'That table has already started.';
  end if;
  if exists (
    select 1
    from public.wanderlust_claims c
    where c.table_id = p_table_id
      and c.user_id = v_uid
      and c.status = 'claimed'
  ) then
    raise exception 'You already have a seat at this table.';
  end if;

  select count(*)::integer into v_taken
  from public.wanderlust_claims c
  where c.table_id = p_table_id
    and c.status = 'claimed';

  if v_taken >= v_capacity then
    raise exception 'This table has no seats left.';
  end if;

  insert into public.wanderlust_members (user_id, role)
  values (v_uid, 'player')
  on conflict (user_id) do nothing;

  insert into public.wanderlust_claims (table_id, user_id, status, age_confirmed_at)
  values (p_table_id, v_uid, 'claimed', now());

  return v_capacity - v_taken - 1;
exception
  when unique_violation then
    raise exception 'You already have a seat at this table.';
end;
$$;

create or replace function public.wanderlust_release_seat(p_table_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_updated integer;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Sign in to claim a seat.';
  end if;
  update public.wanderlust_claims
  set status = 'cancelled',
      released_at = now()
  where table_id = p_table_id
    and user_id = v_uid
    and status = 'claimed';
  get diagnostics v_updated = row_count;
  if v_updated = 0 then
    raise exception 'You do not have a seat at this table.';
  end if;
end;
$$;

create or replace function public.wanderlust_create_table(
  p_title text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_capacity integer
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to claim a seat.';
  end if;
  if not public.wanderlust_is_staff() then
    raise exception 'A DM or admin role on this draft is required.';
  end if;
  v_title := btrim(coalesce(p_title, ''));
  if v_title = '' or char_length(v_title) > 80 then
    raise exception 'Use a title of 80 characters or fewer.';
  end if;
  if p_capacity is null or p_capacity < 1 or p_capacity > 12 then
    raise exception 'Use a seat count from 1 to 12.';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception 'Use a start time that is before the end time.';
  end if;
  if p_starts_at <= now() then
    raise exception 'Use a start time that has not passed.';
  end if;
  insert into public.wanderlust_tables (title, starts_at, ends_at, capacity)
  values (v_title, p_starts_at, p_ends_at, p_capacity)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.wanderlust_cancel_table(p_table_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to claim a seat.';
  end if;
  if not public.wanderlust_is_staff() then
    raise exception 'A DM or admin role on this draft is required.';
  end if;
  select t.status into v_status
  from public.wanderlust_tables t
  where t.id = p_table_id
  for update;
  if not found then
    raise exception 'That table is not listed.';
  end if;
  if v_status <> 'scheduled' then
    raise exception 'That table is not open.';
  end if;
  update public.wanderlust_tables
  set status = 'cancelled'
  where id = p_table_id;
end;
$$;

revoke all on function public.wanderlust_is_staff() from public;
revoke all on function public.wanderlust_public_schedule() from public;
revoke all on function public.wanderlust_my_role() from public;
revoke all on function public.wanderlust_staff_schedule() from public;
revoke all on function public.wanderlust_claim_seat(uuid, boolean) from public;
revoke all on function public.wanderlust_release_seat(uuid) from public;
revoke all on function public.wanderlust_create_table(text, timestamptz, timestamptz, integer) from public;
revoke all on function public.wanderlust_cancel_table(uuid) from public;

grant execute on function public.wanderlust_is_staff() to authenticated;
grant execute on function public.wanderlust_public_schedule() to anon, authenticated;
grant execute on function public.wanderlust_my_role() to authenticated;
grant execute on function public.wanderlust_staff_schedule() to authenticated;
grant execute on function public.wanderlust_claim_seat(uuid, boolean) to authenticated;
grant execute on function public.wanderlust_release_seat(uuid) to authenticated;
grant execute on function public.wanderlust_create_table(text, timestamptz, timestamptz, integer) to authenticated;
grant execute on function public.wanderlust_cancel_table(uuid) to authenticated;
