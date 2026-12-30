-- Automatic mission progress from workouts, goal logs, and weekly check-ins.
-- Additive. Safe on a fresh database that does not yet have the January missions.
-- Does not create missions, grant Growth, or send notifications.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.mission_progress_mappings (
  id uuid primary key default gen_random_uuid(),
  objective_id uuid not null unique references public.objectives (id) on delete cascade,
  mission_id uuid not null references public.missions (id) on delete cascade,
  source_type text not null check (source_type in ('workout_logs', 'goal_logs', 'weekly_checkins')),
  increment int not null default 1 check (increment between 1 and 1000),
  enabled boolean not null default true,
  goal_categories text[] not null default '{}'::text[],
  checkin_date_rule text not null default 'friday_or_created'
    check (checkin_date_rule in ('friday_or_created', 'created_at', 'week_friday')),
  checkin_submitted_on_or_after timestamptz,
  excluded_character_ids uuid[] not null default '{}'::uuid[],
  excluded_squad_ids uuid[] not null default '{}'::uuid[],
  manual_baseline int,
  baseline_captured_at timestamptz,
  created_at timestamptz not null default now(),
  constraint mission_progress_mappings_goal_categories_check
    check (
      goal_categories <@ array['intelligence', 'wisdom', 'charisma', 'constitution']::text[]
    )
);

create table if not exists public.mission_progress_entries (
  id uuid primary key default gen_random_uuid(),
  mapping_id uuid not null references public.mission_progress_mappings (id) on delete cascade,
  objective_id uuid not null references public.objectives (id) on delete cascade,
  source_type text not null check (source_type in ('workout_logs', 'goal_logs', 'weekly_checkins')),
  source_id uuid not null,
  character_id uuid not null,
  squad_id uuid,
  amount int not null check (amount between 1 and 1000),
  created_at timestamptz not null default now(),
  unique (objective_id, source_type, source_id)
);

create table if not exists public.mission_progress_failures (
  id uuid primary key default gen_random_uuid(),
  source_type text not null check (source_type in ('workout_logs', 'goal_logs', 'weekly_checkins')),
  source_id uuid not null,
  sqlstate text,
  failed_at timestamptz not null default now()
);

create index if not exists mission_progress_entries_source_idx
  on public.mission_progress_entries (source_type, source_id);
create index if not exists mission_progress_entries_character_idx
  on public.mission_progress_entries (character_id);
create index if not exists mission_progress_mappings_mission_idx
  on public.mission_progress_mappings (mission_id);

comment on table public.mission_progress_mappings is
  'Links an objective to workout_logs, goal_logs, or weekly_checkins. Add a row to automate a later mission.';
comment on table public.mission_progress_entries is
  'One automatic contribution per objective and source row. Does not store notes or other log content.';
comment on column public.mission_progress_mappings.manual_baseline is
  'objectives.current_value captured once when the mapping is first initialized.';
comment on column public.mission_progress_mappings.excluded_squad_ids is
  'Squads omitted from this mapping, including company-wide counts. Empty by default.';
comment on column public.mission_progress_mappings.checkin_date_rule is
  'friday_or_created: Monday weeks use week_start+4; other week starts use created_at, or the player-week Friday if that Friday is the in-range date.';

alter table public.mission_progress_mappings enable row level security;
alter table public.mission_progress_entries enable row level security;
alter table public.mission_progress_failures enable row level security;

drop policy if exists mission_progress_mappings_select on public.mission_progress_mappings;
create policy mission_progress_mappings_select on public.mission_progress_mappings
  for select to authenticated
  using (
    exists (
      select 1 from public.missions m
      where m.id = mission_id and public.is_member(m.guild_id)
    )
  );

drop policy if exists mission_progress_entries_select on public.mission_progress_entries;
create policy mission_progress_entries_select on public.mission_progress_entries
  for select to authenticated
  using (
    public.owns_character(character_id)
    or public.is_staff()
  );

drop policy if exists mission_progress_failures_select on public.mission_progress_failures;
create policy mission_progress_failures_select on public.mission_progress_failures
  for select to authenticated
  using (public.is_staff());

revoke all on public.mission_progress_mappings from public, anon, authenticated;
revoke all on public.mission_progress_entries from public, anon, authenticated;
revoke all on public.mission_progress_failures from public, anon, authenticated;

grant select (
  id, objective_id, mission_id, source_type, increment, enabled, goal_categories, checkin_date_rule
) on public.mission_progress_mappings to authenticated;
grant select on public.mission_progress_entries to authenticated;
grant select on public.mission_progress_failures to authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.objective_has_auto_mission_progress(p_objective_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.mission_progress_mappings
    where objective_id = p_objective_id
  );
$$;

create or replace function public.mission_progress_checkin_weeks_overlap(p_a date, p_b date)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_a is not null and p_b is not null and p_a <= (p_b + 6) and p_b <= (p_a + 6);
$$;

create or replace function public.mission_progress_checkin_date(
  p_week_start date,
  p_created_at timestamptz,
  p_rule text
) returns date
language plpgsql
stable
set search_path = public
as $$
declare
  v_created date;
  v_friday date;
begin
  v_created := public.company_calendar_date(p_created_at);
  v_friday := public.activity_monday(p_week_start) + 4;
  if p_rule = 'created_at' then
    return v_created;
  end if;
  if p_rule = 'week_friday' then
    return p_week_start + 4;
  end if;
  -- Default friday_or_created.
  if extract(isodow from p_week_start) = 1 then
    return p_week_start + 4;
  end if;
  return v_created;
end;
$$;

create or replace function public.mission_progress_checkin_in_range(
  p_week_start date,
  p_created_at timestamptz,
  p_rule text,
  p_start date,
  p_end date,
  p_submitted_on_or_after timestamptz
) returns boolean
language plpgsql
stable
set search_path = public
as $$
declare
  v_created date;
  v_friday date;
  v_primary date;
begin
  if p_submitted_on_or_after is not null and p_created_at < p_submitted_on_or_after then
    return false;
  end if;
  v_created := public.company_calendar_date(p_created_at);
  v_friday := public.activity_monday(p_week_start) + 4;
  v_primary := public.mission_progress_checkin_date(p_week_start, p_created_at, p_rule);
  if (p_start is null or v_primary >= p_start) and (p_end is null or v_primary <= p_end) then
    return true;
  end if;
  -- Late staff entry for a January week still counts when the player-week Friday is in range.
  if coalesce(p_rule, 'friday_or_created') = 'friday_or_created'
     and extract(isodow from p_week_start) <> 1
     and (p_start is null or v_friday >= p_start)
     and (p_end is null or v_friday <= p_end)
  then
    return true;
  end if;
  return false;
end;
$$;

create or replace function public.mission_progress_squad_excluded(
  p_excluded uuid[],
  p_squad_id uuid
) returns boolean
language sql
immutable
set search_path = public
as $$
  select p_squad_id is not null
    and p_excluded is not null
    and p_squad_id = any (p_excluded);
$$;

-- ---------------------------------------------------------------------------
-- Objective totals
-- ---------------------------------------------------------------------------

create or replace function public.recompute_mapped_objective(p_objective_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_map public.mission_progress_mappings%rowtype;
  v_auto int;
  v_next int;
  v_target int;
  v_prev text;
begin
  select * into v_map
  from public.mission_progress_mappings
  where objective_id = p_objective_id;
  if not found then
    return;
  end if;

  select coalesce(sum(amount), 0) into v_auto
  from public.mission_progress_entries
  where objective_id = p_objective_id;

  v_next := greatest(coalesce(v_map.manual_baseline, 0), v_auto);

  select target_value into v_target
  from public.objectives
  where id = p_objective_id
  for update;

  v_prev := current_setting('emc.progression_write', true);
  perform set_config('emc.progression_write', 'on', true);
  update public.objectives
  set current_value = v_next,
      is_complete = case
        when v_target is not null and v_next >= v_target then true
        else false
      end
  where id = p_objective_id;
  perform set_config('emc.progression_write', coalesce(nullif(v_prev, ''), 'off'), true);
exception
  when others then
    perform set_config('emc.progression_write', coalesce(nullif(v_prev, ''), 'off'), true);
    raise;
end;
$$;

create or replace function public.capture_mission_progress_baseline(p_mapping_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_objective uuid;
  v_current int;
begin
  select objective_id into v_objective
  from public.mission_progress_mappings
  where id = p_mapping_id
  for update;
  if v_objective is null then
    return;
  end if;
  if exists (
    select 1 from public.mission_progress_mappings
    where id = p_mapping_id and baseline_captured_at is not null
  ) then
    return;
  end if;
  select current_value into v_current
  from public.objectives
  where id = v_objective
  for update;
  update public.mission_progress_mappings
  set manual_baseline = coalesce(v_current, 0),
      baseline_captured_at = now()
  where id = p_mapping_id
    and baseline_captured_at is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Eligibility and per-row reconcile
-- ---------------------------------------------------------------------------

create or replace function public.mission_progress_workout_eligible(
  p_map public.mission_progress_mappings,
  p_character uuid,
  p_date date
) returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_mission public.missions%rowtype;
  v_assigned uuid;
  v_guild uuid;
  v_squad uuid;
begin
  if not p_map.enabled then
    return false;
  end if;
  select * into v_mission from public.missions where id = p_map.mission_id;
  if not found or v_mission.status is distinct from 'active' then
    return false;
  end if;
  select assigned_to into v_assigned from public.objectives where id = p_map.objective_id;
  select guild_id, squad_id into v_guild, v_squad from public.characters where id = p_character;
  if v_guild is distinct from v_mission.guild_id then
    return false;
  end if;
  if v_assigned is not null and v_assigned is distinct from p_character then
    return false;
  end if;
  if v_mission.squad_id is not null and v_squad is distinct from v_mission.squad_id then
    return false;
  end if;
  if p_character = any (p_map.excluded_character_ids) then
    return false;
  end if;
  if public.mission_progress_squad_excluded(p_map.excluded_squad_ids, v_squad) then
    return false;
  end if;
  if v_mission.start_date is not null and p_date < v_mission.start_date then
    return false;
  end if;
  if v_mission.end_date is not null and p_date > v_mission.end_date then
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.mission_progress_goal_eligible(
  p_map public.mission_progress_mappings,
  p_character uuid,
  p_goal uuid,
  p_date date
) returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_category text;
begin
  if not public.mission_progress_workout_eligible(p_map, p_character, p_date) then
    return false;
  end if;
  if p_map.goal_categories is not null and cardinality(p_map.goal_categories) > 0 then
    select category into v_category from public.goals where id = p_goal;
    if v_category is null or not (v_category = any (p_map.goal_categories)) then
      return false;
    end if;
  end if;
  return true;
end;
$$;

create or replace function public.mission_progress_checkin_eligible(
  p_map public.mission_progress_mappings,
  p_row public.weekly_checkins
) returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_mission public.missions%rowtype;
  v_assigned uuid;
  v_guild uuid;
  v_char_squad uuid;
begin
  if not p_map.enabled then
    return false;
  end if;
  select * into v_mission from public.missions where id = p_map.mission_id;
  if not found or v_mission.status is distinct from 'active' then
    return false;
  end if;
  if p_row.guild_id is distinct from v_mission.guild_id then
    return false;
  end if;
  select assigned_to into v_assigned from public.objectives where id = p_map.objective_id;
  select guild_id, squad_id into v_guild, v_char_squad from public.characters where id = p_row.character_id;
  if v_guild is distinct from v_mission.guild_id then
    return false;
  end if;
  if v_assigned is not null and v_assigned is distinct from p_row.character_id then
    return false;
  end if;
  -- Squad missions use the squad recorded on the check-in. A check-in with no squad is not credited to a squad.
  if v_mission.squad_id is not null and p_row.squad_id is distinct from v_mission.squad_id then
    return false;
  end if;
  if p_row.character_id = any (p_map.excluded_character_ids) then
    return false;
  end if;
  if public.mission_progress_squad_excluded(p_map.excluded_squad_ids, p_row.squad_id)
     or public.mission_progress_squad_excluded(p_map.excluded_squad_ids, v_char_squad)
  then
    return false;
  end if;
  return public.mission_progress_checkin_in_range(
    p_row.week_start,
    p_row.created_at,
    p_map.checkin_date_rule,
    v_mission.start_date,
    v_mission.end_date,
    p_map.checkin_submitted_on_or_after
  );
end;
$$;

create or replace function public.mission_progress_keep_existing_credit(
  p_map public.mission_progress_mappings,
  p_source_type text,
  p_source_id uuid,
  p_character uuid
) returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_mission public.missions%rowtype;
  v_assigned uuid;
  v_guild uuid;
  v_date date;
  v_goal uuid;
  v_checkin public.weekly_checkins%rowtype;
begin
  if not p_map.enabled then
    return true;
  end if;
  select * into v_mission from public.missions where id = p_map.mission_id;
  if not found or v_mission.status is distinct from 'active' then
    return true;
  end if;
  select assigned_to into v_assigned from public.objectives where id = p_map.objective_id;
  select guild_id into v_guild from public.characters where id = p_character;
  if v_guild is distinct from v_mission.guild_id then
    return false;
  end if;
  if v_assigned is not null and v_assigned is distinct from p_character then
    return false;
  end if;
  if p_character = any (p_map.excluded_character_ids) then
    return false;
  end if;

  if p_source_type = 'workout_logs' then
    select date into v_date from public.workout_logs where id = p_source_id;
    if v_date is null then
      return false;
    end if;
  elsif p_source_type = 'goal_logs' then
    select completed_on, goal_id into v_date, v_goal from public.goal_logs where id = p_source_id;
    if v_date is null then
      return false;
    end if;
    if p_map.goal_categories is not null and cardinality(p_map.goal_categories) > 0 then
      if not exists (
        select 1 from public.goals g
        where g.id = v_goal and g.category = any (p_map.goal_categories)
      ) then
        return false;
      end if;
    end if;
  else
    select * into v_checkin from public.weekly_checkins where id = p_source_id;
    if not found then
      return false;
    end if;
    if v_checkin.guild_id is distinct from v_mission.guild_id then
      return false;
    end if;
    if not public.mission_progress_checkin_in_range(
      v_checkin.week_start, v_checkin.created_at, p_map.checkin_date_rule,
      v_mission.start_date, v_mission.end_date, p_map.checkin_submitted_on_or_after
    ) then
      return false;
    end if;
    -- Overlap is handled by the caller; a still-dated check-in keeps credit unless it lost the overlap contest.
    return true;
  end if;

  if v_mission.start_date is not null and v_date < v_mission.start_date then
    return false;
  end if;
  if v_mission.end_date is not null and v_date > v_mission.end_date then
    return false;
  end if;
  return true;
end;
$$;

create or replace function public.lock_mapped_objectives(p_objective_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_objective_ids is null then
    return;
  end if;
  for v_id in
    select distinct x from unnest(p_objective_ids) as x where x is not null order by 1
  loop
    perform 1 from public.objectives where id = v_id for update;
  end loop;
end;
$$;

create or replace function public.reconcile_mission_progress_source(
  p_source_type text,
  p_source_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_map public.mission_progress_mappings%rowtype;
  v_workout public.workout_logs%rowtype;
  v_goal public.goal_logs%rowtype;
  v_checkin public.weekly_checkins%rowtype;
  v_eligible boolean;
  v_character uuid;
  v_squad uuid;
  v_objectives uuid[];
  v_found boolean := false;
  v_keep uuid;
  v_other public.weekly_checkins%rowtype;
begin
  if current_setting('emc.mission_progress_force_fail', true) = 'on' then
    raise exception 'forced mission progress failure';
  end if;
  if p_source_type not in ('workout_logs', 'goal_logs', 'weekly_checkins') or p_source_id is null then
    return;
  end if;

  perform pg_advisory_xact_lock(872314, hashtext(p_source_type || ':' || p_source_id::text));
  perform set_config('lock_timeout', '2s', true);

  select coalesce(array_agg(objective_id order by objective_id), '{}'::uuid[])
    into v_objectives
  from public.mission_progress_mappings
  where source_type = p_source_type;
  perform public.lock_mapped_objectives(v_objectives);

  if p_source_type = 'workout_logs' then
    select * into v_workout from public.workout_logs where id = p_source_id;
    v_found := found;
    v_character := v_workout.character_id;
  elsif p_source_type = 'goal_logs' then
    select * into v_goal from public.goal_logs where id = p_source_id;
    v_found := found;
    v_character := v_goal.character_id;
  else
    select * into v_checkin from public.weekly_checkins where id = p_source_id;
    v_found := found;
    v_character := v_checkin.character_id;
    if v_character is not null then
      perform pg_advisory_xact_lock(872315, hashtext(v_character::text));
    end if;
  end if;

  if not v_found then
    select e.character_id into v_character
    from public.mission_progress_entries e
    where e.source_type = p_source_type and e.source_id = p_source_id
    limit 1;
    delete from public.mission_progress_entries
    where source_type = p_source_type and source_id = p_source_id;
    for v_map in
      select * from public.mission_progress_mappings
      where source_type = p_source_type
      order by objective_id
    loop
      perform public.recompute_mapped_objective(v_map.objective_id);
    end loop;
    return;
  end if;

  for v_map in
    select * from public.mission_progress_mappings
    where source_type = p_source_type
    order by objective_id
  loop
    if not v_map.enabled then
      continue;
    end if;

    v_eligible := false;
    v_squad := null;
    v_keep := null;
    if p_source_type = 'workout_logs' then
      v_eligible := public.mission_progress_workout_eligible(v_map, v_workout.character_id, v_workout.date);
      select squad_id into v_squad from public.characters where id = v_workout.character_id;
      v_character := v_workout.character_id;
    elsif p_source_type = 'goal_logs' then
      v_eligible := public.mission_progress_goal_eligible(v_map, v_goal.character_id, v_goal.goal_id, v_goal.completed_on);
      select squad_id into v_squad from public.characters where id = v_goal.character_id;
      v_character := v_goal.character_id;
    else
      v_eligible := public.mission_progress_checkin_eligible(v_map, v_checkin);
      v_squad := v_checkin.squad_id;
      v_character := v_checkin.character_id;
      if v_eligible then
        -- At most one check-in per character per overlapping week window.
        select e.source_id into v_keep
        from public.mission_progress_entries e
        join public.weekly_checkins c on c.id = e.source_id
        where e.objective_id = v_map.objective_id
          and e.character_id = v_character
          and e.source_id is distinct from p_source_id
          and public.mission_progress_checkin_weeks_overlap(c.week_start, v_checkin.week_start)
        order by c.created_at, c.id
        limit 1;
        if v_keep is not null then
          -- Keep the earlier credited row; skip this overlapping check-in.
          v_eligible := false;
        else
          -- If this row is earlier than an already credited overlap, replace the later credit.
          delete from public.mission_progress_entries e
          using public.weekly_checkins c
          where e.objective_id = v_map.objective_id
            and e.character_id = v_character
            and e.source_id = c.id
            and e.source_id is distinct from p_source_id
            and public.mission_progress_checkin_weeks_overlap(c.week_start, v_checkin.week_start)
            and (c.created_at, c.id) > (v_checkin.created_at, v_checkin.id);
        end if;
      end if;
    end if;

    if v_eligible then
      insert into public.mission_progress_entries (
        mapping_id, objective_id, source_type, source_id, character_id, squad_id, amount
      ) values (
        v_map.id, v_map.objective_id, p_source_type, p_source_id, v_character, v_squad, v_map.increment
      )
      on conflict (objective_id, source_type, source_id) do nothing;
    elsif exists (
      select 1 from public.mission_progress_entries
      where objective_id = v_map.objective_id
        and source_type = p_source_type
        and source_id = p_source_id
    )
    and v_keep is null
    and public.mission_progress_keep_existing_credit(
      v_map, p_source_type, p_source_id, v_character
    ) then
      -- Squad changes after the first credit stay with the squad originally stored.
      null;
    else
      delete from public.mission_progress_entries
      where objective_id = v_map.objective_id
        and source_type = p_source_type
        and source_id = p_source_id;
    end if;

    perform public.recompute_mapped_objective(v_map.objective_id);
  end loop;
end;
$$;

-- After a check-in change, resync overlapping siblings for that character.
create or replace function public.sync_character_checkin_progress(p_character_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_character_id is null then
    return;
  end if;
  perform pg_advisory_xact_lock(872315, hashtext(p_character_id::text));
  for v_id in
    select id from public.weekly_checkins
    where character_id = p_character_id
    order by created_at, id
  loop
    perform public.reconcile_mission_progress_source('weekly_checkins', v_id);
  end loop;
end;
$$;

create or replace function public.reconcile_mission_progress()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_map public.mission_progress_mappings%rowtype;
begin
  for v_map in
    select * from public.mission_progress_mappings order by objective_id
  loop
    perform public.capture_mission_progress_baseline(v_map.id);
  end loop;

  -- Drop contributions whose source row is gone.
  delete from public.mission_progress_entries e
  where (e.source_type = 'workout_logs' and not exists (select 1 from public.workout_logs w where w.id = e.source_id))
     or (e.source_type = 'goal_logs' and not exists (select 1 from public.goal_logs g where g.id = e.source_id))
     or (e.source_type = 'weekly_checkins' and not exists (select 1 from public.weekly_checkins c where c.id = e.source_id));

  for v_id in select id from public.workout_logs order by id loop
    perform public.reconcile_mission_progress_source('workout_logs', v_id);
  end loop;
  for v_id in select id from public.goal_logs order by id loop
    perform public.reconcile_mission_progress_source('goal_logs', v_id);
  end loop;
  for v_id in
    select id from public.weekly_checkins order by created_at, id
  loop
    perform public.reconcile_mission_progress_source('weekly_checkins', v_id);
  end loop;

  for v_map in
    select * from public.mission_progress_mappings order by objective_id
  loop
    perform public.recompute_mapped_objective(v_map.objective_id);
  end loop;
end;
$$;

create or replace function public.staff_reconcile_mission_progress()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Staff role required';
  end if;
  perform public.reconcile_mission_progress();
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers: never fail the source write
-- ---------------------------------------------------------------------------

create or replace function public.mission_progress_source_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type text;
  v_id uuid;
  v_character uuid;
  v_prev text;
begin
  v_type := tg_argv[0];
  if tg_op = 'DELETE' then
    v_id := old.id;
    v_character := old.character_id;
  else
    v_id := new.id;
    v_character := new.character_id;
  end if;

  begin
    v_prev := current_setting('emc.progression_write', true);
    perform public.reconcile_mission_progress_source(v_type, v_id);
    if v_type = 'weekly_checkins' and v_character is not null then
      perform public.sync_character_checkin_progress(v_character);
    end if;
    perform set_config('emc.progression_write', coalesce(nullif(v_prev, ''), 'off'), true);
  exception
    when others then
      begin
        perform set_config('emc.progression_write', coalesce(nullif(v_prev, ''), 'off'), true);
        insert into public.mission_progress_failures (source_type, source_id, sqlstate)
        values (v_type, v_id, sqlstate);
      exception
        when others then
          raise warning 'mission progress tracking failed';
      end;
  end;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists workout_logs_mission_progress on public.workout_logs;
create trigger workout_logs_mission_progress
  after insert or update or delete on public.workout_logs
  for each row execute function public.mission_progress_source_trigger('workout_logs');

drop trigger if exists goal_logs_mission_progress on public.goal_logs;
create trigger goal_logs_mission_progress
  after insert or update or delete on public.goal_logs
  for each row execute function public.mission_progress_source_trigger('goal_logs');

drop trigger if exists weekly_checkins_mission_progress on public.weekly_checkins;
create trigger weekly_checkins_mission_progress
  after insert or update or delete on public.weekly_checkins
  for each row execute function public.mission_progress_source_trigger('weekly_checkins');

-- ---------------------------------------------------------------------------
-- Manual progress guards
-- ---------------------------------------------------------------------------

create or replace function public.log_objective_progress(
  p_objective_id uuid,
  p_amount int,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_character_id uuid;
  v_squad uuid;
  v_mission_squad uuid;
  v_mission_guild uuid;
  v_assigned uuid;
  v_target int;
  v_current int;
  v_prev text;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000 then
    raise exception 'Progress amount must be between 1 and 1000';
  end if;

  select c.id, c.squad_id into v_character_id, v_squad
  from public.characters c
  where c.user_id = v_user;

  if v_character_id is null then
    raise exception 'Create a character first';
  end if;

  select m.squad_id, m.guild_id, o.assigned_to, o.target_value, o.current_value
    into v_mission_squad, v_mission_guild, v_assigned, v_target, v_current
  from public.objectives o
  join public.missions m on m.id = o.mission_id
  where o.id = p_objective_id
  for update of o;

  if not found then
    raise exception 'Objective not found';
  end if;
  if not public.is_member(v_mission_guild) then
    raise exception 'Not your company';
  end if;
  if v_assigned is not null and v_assigned <> v_character_id then
    raise exception 'That objective is assigned to someone else';
  end if;
  if v_mission_squad is not null and v_squad is distinct from v_mission_squad then
    raise exception 'That challenge is for another squad';
  end if;
  if public.objective_has_auto_mission_progress(p_objective_id) then
    raise exception 'This mission counts logged activity automatically';
  end if;

  v_prev := current_setting('emc.progression_write', true);
  perform set_config('emc.progression_write', 'on', true);
  update public.objectives
  set current_value = current_value + p_amount,
      is_complete = case
        when target_value is not null and current_value + p_amount >= target_value then true
        else is_complete
      end
  where id = p_objective_id
  returning current_value, target_value into v_current, v_target;
  perform set_config('emc.progression_write', coalesce(nullif(v_prev, ''), 'off'), true);

  return jsonb_build_object(
    'objective_id', p_objective_id,
    'current_value', v_current,
    'target_value', v_target,
    'note', p_note
  );
end;
$$;

create or replace function public.log_activity(p_kind text, p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_character_id uuid;
  v_owner uuid;
  v_guild uuid;
  v_inducted timestamptz;
  v_log_id uuid;
  v_existing_points int;
  v_existing_status text;
  v_date date;
  v_today date;
  v_awarded int := 0;
  v_pool text;
  v_status text := 'none';
  v_library uuid;
  v_equipment text;
  v_tier text;
  v_published boolean;
  v_attribute text;
  v_title text;
  v_library_guild uuid;
  v_char_tier text;
  v_vet_week int;
  v_week int;
  v_approve boolean;
  v_client uuid;
  v_goal_id uuid;
  v_goal_character uuid;
  v_category text;
  v_session_id uuid;
  v_session_guild uuid;
  v_objective jsonb;
  v_impact jsonb;
  v_bad boolean := false;
  v_outcome text := '';
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;
  if p_payload is null then
    p_payload := '{}'::jsonb;
  end if;
  v_bad := coalesce((p_payload->>'bad_day')::boolean, false);
  if p_kind not in ('workout', 'goal', 'checkin') then
    raise exception 'Unknown activity';
  end if;

  if nullif(p_payload->>'character_id', '') is null then
    select id, guild_id, inducted_at
      into v_character_id, v_guild, v_inducted
    from public.characters
    where user_id = v_user;
  else
    v_character_id := (p_payload->>'character_id')::uuid;
    select user_id, guild_id, inducted_at
      into v_owner, v_guild, v_inducted
    from public.characters
    where id = v_character_id;
    if v_owner is distinct from v_user then
      raise exception 'Not your character';
    end if;
  end if;

  if v_character_id is null then
    raise exception 'Create a character first';
  end if;

  v_today := public.company_today();
  select award_requires_approval into v_approve from public.scoring_config where id = 1;

  if p_kind = 'checkin' then
    v_session_id := (p_payload->>'session_id')::uuid;
    select guild_id into v_session_guild from public.sessions where id = v_session_id;
    if v_session_guild is null then
      raise exception 'Session not found';
    end if;
    if v_session_guild is distinct from v_guild then
      raise exception 'That session is not for your company';
    end if;
    begin
      insert into public.session_attendance (session_id, character_id, award_status)
      values (
        v_session_id,
        v_character_id,
        case when v_approve then 'pending' else 'none' end
      )
      returning id into v_log_id;
    exception
      when unique_violation then
        v_status := 'none';
        v_log_id := null;
    end;
    if v_log_id is not null and not v_approve then
      perform set_config('emc.internal_award', 'on', true);
      v_awarded := public.award_attribute_points(
        v_character_id, 'attendance', v_log_id, v_today, 'Attendance'
      );
      v_outcome := coalesce(current_setting('emc.growth_outcome', true), '');
      perform set_config('emc.internal_award', 'off', true);
      v_status := case when v_awarded > 0 then 'awarded' else 'none' end;
      update public.session_attendance set award_status = v_status where id = v_log_id;
    elsif v_log_id is not null then
      v_status := 'pending';
      v_awarded := 0;
    end if;
    v_impact := public.character_impact(v_character_id);
    return v_impact || jsonb_build_object(
      'kind', 'checkin',
      'log_id', coalesce(v_log_id, v_session_id),
      'points_delta', v_awarded,
      'pool', 'free',
      'status', v_status,
      'objective_progress', null,
      'growth_outcome', nullif(v_outcome, ''),
      'welcome_back', false,
      'bad_day', false
    );
  end if;

  if nullif(p_payload->>'date', '') is not null then
    v_date := (p_payload->>'date')::date;
  elsif nullif(p_payload->>'completed_on', '') is not null then
    v_date := (p_payload->>'completed_on')::date;
  else
    v_date := v_today;
  end if;

  if v_date > v_today then
    raise exception 'Future workout dates are rejected';
  end if;

  if p_kind = 'workout' then
    if nullif(p_payload->>'client_id', '') is not null then
      v_client := (p_payload->>'client_id')::uuid;
      select id, points_awarded, status
        into v_log_id, v_existing_points, v_existing_status
      from public.workout_logs
      where character_id = v_character_id and client_id = v_client;
      if found then
        v_impact := public.character_impact(v_character_id);
        return v_impact || jsonb_build_object(
          'kind', 'workout',
          'log_id', v_log_id,
          'points_delta', v_existing_points,
          'pool', 'physical',
          'status', v_existing_status,
          'objective_progress', null,
          'replayed', true
        );
      end if;
    end if;

    if coalesce((p_payload->>'is_custom')::boolean, true) then
      if nullif(btrim(p_payload->>'exercise'), '') is null or nullif(btrim(p_payload->>'type'), '') is null then
        raise exception 'Exercise and type are required';
      end if;
      insert into public.workout_logs (
        character_id, date, type, exercise, sets, reps, weight, duration_minutes, notes,
        is_custom, award_track, status, points_awarded, client_id, bad_day
      ) values (
        v_character_id,
        v_date,
        btrim(p_payload->>'type'),
        btrim(p_payload->>'exercise'),
        nullif(p_payload->>'sets', '')::int,
        nullif(p_payload->>'reps', '')::int,
        nullif(p_payload->>'weight', '')::numeric,
        nullif(p_payload->>'duration_minutes', '')::int,
        nullif(p_payload->>'notes', ''),
        true,
        'custom',
        'none',
        0,
        v_client,
        v_bad
      )
      returning id into v_log_id;
      v_pool := 'physical';
    else
      v_library := (p_payload->>'library_workout_id')::uuid;
      v_equipment := p_payload->>'equipment';
      select tier, published, attribute, title, guild_id
        into v_tier, v_published, v_attribute, v_title, v_library_guild
      from public.workout_library
      where id = v_library;
      if not found or not v_published or v_library_guild is distinct from v_guild then
        raise exception 'That drill is not available';
      end if;
      if v_equipment not in ('functional', 'full_gym', 'at_home') then
        raise exception 'Choose an equipment version';
      end if;
      if not exists (
        select 1 from public.workout_versions
        where workout_id = v_library and equipment = v_equipment
      ) then
        raise exception 'That equipment version is not on this drill';
      end if;

      v_char_tier := case when v_inducted is null then 'recruit' else 'inducted' end;
      if v_tier = 'veteran' then
        select veteran_tier_start_week into v_vet_week from public.scoring_config where id = 1;
        v_week := public.adventure_week(v_today);
        if v_vet_week is null or v_inducted is null or v_week is null or v_week < v_vet_week then
          raise exception 'Veteran tier is not open yet';
        end if;
      elsif v_tier <> v_char_tier then
        raise exception 'That drill is for a different tier';
      end if;

      insert into public.workout_logs (
        character_id, date, type, exercise, sets, reps, weight, duration_minutes, notes,
        library_workout_id, equipment, is_custom, award_track, status, points_awarded, client_id, bad_day
      ) values (
        v_character_id, v_date, v_attribute, v_title,
        nullif(p_payload->>'sets', '')::int,
        nullif(p_payload->>'reps', '')::int,
        nullif(p_payload->>'weight', '')::numeric,
        nullif(p_payload->>'duration_minutes', '')::int,
        nullif(p_payload->>'notes', ''),
        v_library, v_equipment, false, 'prescribed', 'none', 0, v_client, v_bad
      )
      returning id into v_log_id;
      v_pool := 'physical';
    end if;

    if lower(coalesce(p_payload->>'bank_pool', '')) = 'constitution' then
      v_pool := 'constitution';
    end if;
    update public.workout_logs set bank_pool = v_pool where id = v_log_id;

    if v_approve then
      perform set_config('emc.progression_write', 'on', true);
      update public.workout_logs set status = 'pending' where id = v_log_id;
      perform set_config('emc.progression_write', 'off', true);
      v_status := 'pending';
      v_awarded := 0;
      v_outcome := 'pending';
    else
      perform set_config('emc.internal_award', 'on', true);
      v_awarded := public.award_attribute_points(
        v_character_id, 'workout', v_log_id, v_date, coalesce(nullif(p_payload->>'exercise', ''), 'Workout')
      );
      perform set_config('emc.internal_award', 'off', true);
      v_outcome := coalesce(current_setting('emc.growth_outcome', true), '');
      v_status := case when v_awarded > 0 then 'awarded' else 'none' end;
    end if;
    perform public.after_qualifying_log(v_character_id, 'workout', v_log_id, v_date, v_bad);
  elsif p_kind = 'goal' then
    v_goal_id := (p_payload->>'goal_id')::uuid;
    select character_id, category into v_goal_character, v_category
    from public.goals where id = v_goal_id;
    if not found or v_goal_character <> v_character_id then
      raise exception 'Goal not found';
    end if;
    if v_category = 'constitution' then
      v_pool := 'constitution';
    elsif v_category = 'charisma' then
      v_pool := 'social';
    else
      v_pool := 'mental';
    end if;

    insert into public.goal_logs (goal_id, character_id, completed_on, notes, status, points_awarded)
    values (v_goal_id, v_character_id, v_date, nullif(p_payload->>'notes', ''), 'none', 0)
    returning id into v_log_id;

    if v_approve then
      perform set_config('emc.progression_write', 'on', true);
      update public.goal_logs set status = 'pending' where id = v_log_id;
      perform set_config('emc.progression_write', 'off', true);
      v_status := 'pending';
      v_awarded := 0;
      v_outcome := 'pending';
    else
      perform set_config('emc.internal_award', 'on', true);
      v_awarded := public.award_attribute_points(
        v_character_id, 'goal', v_log_id, v_date, 'Goal completed'
      );
      perform set_config('emc.internal_award', 'off', true);
      v_outcome := coalesce(current_setting('emc.growth_outcome', true), '');
      v_status := case when v_awarded > 0 then 'awarded' else 'none' end;
    end if;
    perform public.after_qualifying_log(v_character_id, 'goal', v_log_id, v_date, false);
  end if;

  if nullif(p_payload->>'objective_id', '') is not null then
    if not public.objective_has_auto_mission_progress((p_payload->>'objective_id')::uuid) then
      v_objective := public.log_objective_progress(
        (p_payload->>'objective_id')::uuid,
        coalesce(nullif(p_payload->>'objective_amount', '')::int, 1),
        nullif(p_payload->>'notes', '')
      );
    end if;
  end if;

  v_impact := public.character_impact(v_character_id);
  return v_impact || jsonb_build_object(
    'kind', p_kind,
    'log_id', v_log_id,
    'points_delta', v_awarded,
    'pool', v_pool,
    'status', v_status,
    'objective_progress', v_objective,
    'growth_outcome', nullif(v_outcome, ''),
    'welcome_back', current_setting('emc.welcome_back', true) = 'on',
    'bad_day', v_bad
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Seed January mappings only when the live rows exist
-- ---------------------------------------------------------------------------

create or replace function public.seed_january_mission_progress_mappings()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guild uuid;
  v_ccc uuid;
  v_rbm uuid;
  v_submitted timestamptz := timestamptz '2027-01-01 00:00:00 America/Denver';
begin
  select id into v_guild from public.guilds where slug = 'emc' limit 1;
  if v_guild is null then
    return;
  end if;
  select id into v_ccc from public.squads where guild_id = v_guild and name = 'CCC' limit 1;
  select id into v_rbm from public.squads where guild_id = v_guild and name = 'RBM' limit 1;

  insert into public.mission_progress_mappings (
    objective_id, mission_id, source_type, increment, enabled,
    checkin_date_rule, checkin_submitted_on_or_after
  )
  select o.id, m.id, 'workout_logs', 1, true, 'friday_or_created', null
  from public.missions m
  join public.objectives o on o.mission_id = m.id
  where m.id = '7c6adc7c-97e8-4081-875e-07dcb195c101'
    and o.id = '2cd165db-f79a-4dac-a527-c3cec262fd62'
    and m.guild_id = v_guild
    and m.squad_id is null
  on conflict (objective_id) do nothing;

  insert into public.mission_progress_mappings (
    objective_id, mission_id, source_type, increment, enabled,
    checkin_date_rule, checkin_submitted_on_or_after
  )
  select o.id, m.id, 'goal_logs', 1, true, 'friday_or_created', null
  from public.missions m
  join public.objectives o on o.mission_id = m.id
  where m.id = '8cc89e10-beeb-4c92-89f3-8f5010aa8792'
    and o.id = '33759aae-7289-4f32-aa74-27a237bc3a53'
    and m.guild_id = v_guild
    and m.squad_id is null
  on conflict (objective_id) do nothing;

  if v_ccc is not null then
    insert into public.mission_progress_mappings (
      objective_id, mission_id, source_type, increment, enabled,
      checkin_date_rule, checkin_submitted_on_or_after
    )
    select o.id, m.id, 'weekly_checkins', 1, true, 'friday_or_created', v_submitted
    from public.missions m
    join public.objectives o on o.mission_id = m.id
    where m.id = '1e766865-ffb5-415a-baa2-3d106920d41b'
      and o.id = '6f5cdb2a-d55a-47de-b229-76d98e46517f'
      and m.guild_id = v_guild
      and m.squad_id = v_ccc
    on conflict (objective_id) do nothing;
  end if;

  if v_rbm is not null then
    insert into public.mission_progress_mappings (
      objective_id, mission_id, source_type, increment, enabled,
      checkin_date_rule, checkin_submitted_on_or_after
    )
    select o.id, m.id, 'weekly_checkins', 1, true, 'friday_or_created', v_submitted
    from public.missions m
    join public.objectives o on o.mission_id = m.id
    where m.id = 'e048b161-7f22-476e-9675-19860933665e'
      and o.id = '625764ee-b618-4817-90cd-c317cba1a49a'
      and m.guild_id = v_guild
      and m.squad_id = v_rbm
    on conflict (objective_id) do nothing;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke all on function public.objective_has_auto_mission_progress(uuid) from public, anon;
grant execute on function public.objective_has_auto_mission_progress(uuid) to authenticated;

revoke all on function public.mission_progress_checkin_weeks_overlap(date, date) from public, anon, authenticated;
revoke all on function public.mission_progress_checkin_date(date, timestamptz, text) from public, anon, authenticated;
revoke all on function public.mission_progress_checkin_in_range(date, timestamptz, text, date, date, timestamptz) from public, anon, authenticated;
revoke all on function public.mission_progress_squad_excluded(uuid[], uuid) from public, anon, authenticated;
revoke all on function public.recompute_mapped_objective(uuid) from public, anon, authenticated;
revoke all on function public.capture_mission_progress_baseline(uuid) from public, anon, authenticated;
revoke all on function public.mission_progress_workout_eligible(public.mission_progress_mappings, uuid, date) from public, anon, authenticated;
revoke all on function public.mission_progress_goal_eligible(public.mission_progress_mappings, uuid, uuid, date) from public, anon, authenticated;
revoke all on function public.mission_progress_checkin_eligible(public.mission_progress_mappings, public.weekly_checkins) from public, anon, authenticated;
revoke all on function public.mission_progress_keep_existing_credit(public.mission_progress_mappings, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.lock_mapped_objectives(uuid[]) from public, anon, authenticated;
revoke all on function public.reconcile_mission_progress_source(text, uuid) from public, anon, authenticated;
revoke all on function public.sync_character_checkin_progress(uuid) from public, anon, authenticated;
revoke all on function public.reconcile_mission_progress() from public, anon, authenticated;
revoke all on function public.mission_progress_source_trigger() from public, anon, authenticated;
revoke all on function public.seed_january_mission_progress_mappings() from public, anon, authenticated;

revoke all on function public.staff_reconcile_mission_progress() from public, anon;
grant execute on function public.staff_reconcile_mission_progress() to authenticated;

revoke all on function public.log_objective_progress(uuid, int, text) from public, anon;
grant execute on function public.log_objective_progress(uuid, int, text) to authenticated;
revoke all on function public.log_activity(text, jsonb) from public, anon;
grant execute on function public.log_activity(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Install under lock, seed, baseline, backfill
-- ---------------------------------------------------------------------------

do $$
declare
  v_map record;
begin
  lock table public.workout_logs in share row exclusive mode;
  lock table public.goal_logs in share row exclusive mode;
  lock table public.weekly_checkins in share row exclusive mode;
  lock table public.objectives in share row exclusive mode;
  lock table public.missions in share row exclusive mode;

  perform public.seed_january_mission_progress_mappings();

  for v_map in select id from public.mission_progress_mappings order by objective_id loop
    perform public.capture_mission_progress_baseline(v_map.id);
  end loop;

  perform public.reconcile_mission_progress();
end $$;
