-- Not applied. Launch gate, first-cohort membership, and the scoring numbers John set on Dec 8, 2026.
-- Additive columns and tables only. The single scoring_config row (id = 1) is the one allowed data change.
-- Nobody is enrolled. John decides who is in the first cohort.

alter table public.scoring_config
  add column if not exists growth_launch_date date not null default date '2027-01-01',
  add column if not exists dedication_date date not null default date '2027-01-01',
  add column if not exists dedication_log_by date not null default date '2027-01-03',
  add column if not exists catchup_bonus int not null default 1 check (catchup_bonus >= 0),
  add column if not exists checkin_completion_growth int not null default 0 check (checkin_completion_growth >= 0);

comment on column public.scoring_config.growth_launch_date is
  'No Growth is awarded or sealed for a log dated before this America/Denver day.';
comment on column public.scoring_config.dedication_date is
  'A first-cohort workout dated this day can earn the extra award. John should confirm the name before launch.';
comment on column public.scoring_config.dedication_log_by is
  'A workout dated dedication_date still qualifies when it is entered on or before this day. John should confirm this grace.';
comment on column public.scoring_config.catchup_bonus is
  'From week 8, a player behind pace adds this many to the weekly cap and the per-pool cap. 0 turns catch-up off.';
comment on column public.scoring_config.checkin_completion_growth is
  'Flat Growth for filing a Friday check-in. 0 is off. It sits inside the weekly cap and the 27.';

update public.scoring_config
set
  weekly_point_cap = 4,
  pool_point_cap = 2,
  attendance_points = 2,
  backfill_days = 21,
  goal_backfill_days = 21,
  log_visibility = 'staff',
  share_lifting_default = false,
  award_requires_approval = false,
  growth_launch_date = date '2027-01-01',
  dedication_date = date '2027-01-01',
  dedication_log_by = date '2027-01-03',
  catchup_bonus = 1,
  checkin_completion_growth = 0
where id = 1;

create table if not exists public.cohorts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  starts_on date not null,
  growth_eligible boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.cohort_members (
  cohort_id uuid not null references public.cohorts (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  added_by uuid references public.profiles (id),
  added_at timestamptz not null default now(),
  primary key (cohort_id, character_id)
);

create index if not exists idx_cohort_members_character on public.cohort_members (character_id);
create index if not exists idx_cohort_members_added_by on public.cohort_members (added_by);

alter table public.cohorts enable row level security;
alter table public.cohort_members enable row level security;

drop policy if exists cohorts_select on public.cohorts;
create policy cohorts_select on public.cohorts
  for select to authenticated
  using (true);

drop policy if exists cohorts_write on public.cohorts;
create policy cohorts_write on public.cohorts
  for all to authenticated
  using (public.is_dm() or public.is_admin())
  with check (public.is_dm() or public.is_admin());

drop policy if exists cohort_members_select on public.cohort_members;
create policy cohort_members_select on public.cohort_members
  for select to authenticated
  using (
    public.is_dm()
    or public.is_admin()
    or public.is_curator()
    or character_id in (
      select c.id from public.characters c where c.user_id = (select auth.uid())
    )
  );

revoke all on public.cohorts from public, anon;
revoke all on public.cohort_members from public, anon;
grant select on public.cohorts to authenticated;
grant select on public.cohort_members to authenticated;

insert into public.cohorts (id, name, starts_on, growth_eligible)
values (
  'c0c0c0c0-c0c0-40c0-80c0-c0c0c0c0c0c1',
  'First cohort',
  date '2027-01-02',
  true
)
on conflict (id) do nothing;

-- Test clock. Honored only for a postgres session (the disposable RLS suite).
-- Supabase API sessions log in as authenticator, so this setting does nothing there.
create or replace function public.growth_today()
returns date
language sql
stable
set search_path = public
as $$
  select case
    when session_user = 'postgres'
      and nullif(current_setting('emc.award_today', true), '') is not null
    then current_setting('emc.award_today', true)::date
    else public.company_today()
  end;
$$;

create or replace function public.growth_open_for(p_character_id uuid, p_event_date date)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_character_id is not null
    and p_event_date is not null
    and p_event_date >= (select growth_launch_date from public.scoring_config where id = 1)
    and exists (
      select 1
      from public.cohort_members m
      join public.cohorts c on c.id = m.cohort_id
      where m.character_id = p_character_id
        and c.growth_eligible
        and c.id = 'c0c0c0c0-c0c0-40c0-80c0-c0c0c0c0c0c1'
    );
$$;

create or replace function public.enroll_cohort_member(p_cohort uuid, p_character uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guild uuid;
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'Staff role required';
  end if;
  if not exists (select 1 from public.cohorts where id = p_cohort) then
    raise exception 'Cohort not found';
  end if;
  select guild_id into v_guild from public.characters where id = p_character;
  if v_guild is null or not public.is_member(v_guild) then
    raise exception 'Character not found';
  end if;
  insert into public.cohort_members (cohort_id, character_id, added_by)
  values (p_cohort, p_character, auth.uid())
  on conflict (cohort_id, character_id) do nothing;
  perform public.write_award_audit(p_character, 'cohort', null, 0, 'Enrolled in cohort');
end;
$$;

create or replace function public.remove_cohort_member(p_cohort uuid, p_character uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'Staff role required';
  end if;
  delete from public.cohort_members
  where cohort_id = p_cohort and character_id = p_character;
  perform public.write_award_audit(p_character, 'cohort', null, 0, 'Removed from cohort');
end;
$$;

-- Explicit staff action. Test accounts (@example.test) are never included.
-- Officer sheets in the seed use those addresses. John still decides who is in.
create or replace function public.enroll_squad_holders(p_cohort uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_count int := 0;
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'Staff role required';
  end if;
  if not exists (select 1 from public.cohorts where id = p_cohort) then
    raise exception 'Cohort not found';
  end if;
  for v_id in
    select c.id
    from public.characters c
    join public.profiles p on p.id = c.user_id
    where c.squad_id is not null
      and c.guild_id is not null
      and public.is_member(c.guild_id)
      and coalesce(p.email, '') not like '%@example.test'
      and not exists (
        select 1 from public.cohort_members m
        where m.cohort_id = p_cohort and m.character_id = c.id
      )
  loop
    insert into public.cohort_members (cohort_id, character_id, added_by)
    values (p_cohort, v_id, auth.uid());
    perform public.write_award_audit(v_id, 'cohort', null, 0, 'Enrolled with squad holders');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

alter table public.award_audit drop constraint if exists award_audit_kind_check;
alter table public.award_audit add constraint award_audit_kind_check
  check (kind in (
    'grant', 'approval', 'spend', 'muster', 'attendance', 'workout', 'goal', 'bonus', 'checkin',
    'finalize', 'cohort', 'seal', 'reverse'
  ));

revoke all on function public.growth_today() from public, anon;
revoke all on function public.growth_open_for(uuid, date) from public, anon;
revoke all on function public.enroll_cohort_member(uuid, uuid) from public, anon;
revoke all on function public.remove_cohort_member(uuid, uuid) from public, anon;
revoke all on function public.enroll_squad_holders(uuid) from public, anon;

grant execute on function public.growth_today() to authenticated;
grant execute on function public.growth_open_for(uuid, date) to authenticated;
grant execute on function public.enroll_cohort_member(uuid, uuid) to authenticated;
grant execute on function public.remove_cohort_member(uuid, uuid) to authenticated;
grant execute on function public.enroll_squad_holders(uuid) to authenticated;
