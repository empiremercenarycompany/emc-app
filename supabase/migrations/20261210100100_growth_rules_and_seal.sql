-- Not applied. Growth is created when a log qualifies, and a coach seals it in person.
-- award_attribute_points reads scoring_config, applies the launch gate, and leaves a closed log untouched.
-- Existing ledger rows (none live) keep a null sealed_at. No log, goal, or check-in row is updated by this file.

alter table public.attribute_point_ledger
  add column if not exists sealed_at timestamptz,
  add column if not exists sealed_by uuid references public.profiles (id),
  add column if not exists reversed_at timestamptz,
  add column if not exists reversed_by uuid references public.profiles (id),
  add column if not exists reverse_reason text,
  add column if not exists counts_toward_cap boolean not null default true;

create index if not exists idx_ledger_sealed_by on public.attribute_point_ledger (sealed_by);
create index if not exists idx_ledger_reversed_by on public.attribute_point_ledger (reversed_by);

alter table public.attribute_point_ledger drop constraint if exists attribute_point_ledger_source_check;
alter table public.attribute_point_ledger add constraint attribute_point_ledger_source_check
  check (source in (
    'workout', 'goal', 'session', 'squad_goal', 'admin', 'spend', 'staff',
    'nutrition', 'sleep', 'attendance', 'muster', 'dedication', 'checkin', 'achievement'
  ));

alter table public.workout_logs
  add column if not exists bad_day boolean not null default false;

comment on column public.workout_logs.bad_day is
  'Set inside log_activity. Players cannot write this column directly.';

create or replace function public.protect_ledger()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.characters where id = old.character_id) then
      return old;
    end if;
    raise exception 'The point ledger is written by company functions';
  end if;
  if tg_op = 'INSERT' and current_setting('emc.progression_write', true) = 'on' then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and current_setting('emc.progression_write', true) = 'on'
     and new.character_id is not distinct from old.character_id
     and new.source is not distinct from old.source
     and new.source_id is not distinct from old.source_id
     and new.points_awarded is not distinct from old.points_awarded
     and new.pool is not distinct from old.pool
     and new.session_start is not distinct from old.session_start
  then
    return new;
  end if;
  raise exception 'The point ledger is written by company functions';
end;
$$;

create or replace function public.protect_workout_log()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.date > public.growth_today() then
    raise exception 'Future workout dates are rejected';
  end if;
  if current_setting('emc.progression_write', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.points_awarded, 0) <> 0 or new.status is distinct from 'none' then
      raise exception 'Workout points are awarded by the company';
    end if;
    return new;
  end if;
  if new.points_awarded is distinct from old.points_awarded
     or new.status is distinct from old.status
     or new.character_id is distinct from old.character_id
     or new.date is distinct from old.date
     or new.award_track is distinct from old.award_track
     or new.is_custom is distinct from old.is_custom
     or new.client_id is distinct from old.client_id
  then
    raise exception 'Workout points are awarded by the company';
  end if;
  return new;
end;
$$;

create or replace function public.protect_goal_log()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.completed_on > public.growth_today() then
    raise exception 'Future workout dates are rejected';
  end if;
  if current_setting('emc.progression_write', true) = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.points_awarded, 0) <> 0 or new.status is distinct from 'none' then
      raise exception 'Goal points are awarded by the company';
    end if;
    return new;
  end if;
  if new.points_awarded is distinct from old.points_awarded
     or new.status is distinct from old.status
     or new.character_id is distinct from old.character_id
     or new.goal_id is distinct from old.goal_id
     or new.completed_on is distinct from old.completed_on
  then
    raise exception 'Goal points are awarded by the company';
  end if;
  return new;
end;
$$;

create or replace function public.ledger_event_date(p_source text, p_source_id uuid, p_fallback date)
returns date
language plpgsql
stable
set search_path = public
as $$
declare
  v_date date;
begin
  if p_source in ('workout', 'dedication') then
    select date into v_date from public.workout_logs where id = p_source_id;
  elsif p_source = 'goal' then
    select completed_on into v_date from public.goal_logs where id = p_source_id;
  elsif p_source = 'attendance' then
    select s.session_date into v_date
    from public.session_attendance a
    join public.sessions s on s.id = a.session_id
    where a.id = p_source_id;
  elsif p_source = 'checkin' then
    select week_start + 4 into v_date from public.weekly_checkins where id = p_source_id;
  end if;
  return coalesce(v_date, p_fallback);
end;
$$;

create or replace function public.award_attribute_points(
  p_character_id uuid,
  p_source text,
  p_source_id uuid,
  p_event_date date,
  p_reason text
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.scoring_config%rowtype;
  v_today date;
  v_pool text;
  v_unit int;
  v_exempt boolean := false;
  v_cap boolean := true;
  v_week_start date;
  v_week_num int := 0;
  v_week_used int := 0;
  v_pool_used int := 0;
  v_awarded_total int := 0;
  v_award int := 0;
  v_weekly_cap int;
  v_pool_cap int;
  v_log_character uuid;
  v_bank text;
  v_category text;
  v_goal_character uuid;
  v_completed date;
  v_bonus uuid;
  v_session_day date;
  v_created date;
  v_extra int;
  v_touch boolean := true;
begin
  if current_setting('emc.internal_award', true) is distinct from 'on' then
    raise exception 'Point awards are made by company functions';
  end if;
  if p_source not in ('workout', 'goal', 'attendance', 'checkin', 'achievement') then
    raise exception 'Unknown point source';
  end if;

  select * into v_cfg from public.scoring_config where id = 1;
  if v_cfg.id is null or v_cfg.cohort_start is null then
    raise exception 'Progression config is invalid';
  end if;

  perform 1 from public.characters where id = p_character_id for update;
  if not found then
    raise exception 'Character not found';
  end if;

  if p_source_id is not null and exists (
    select 1 from public.attribute_point_ledger
    where source = p_source and source_id = p_source_id and points_awarded > 0 and reversed_at is null
  ) then
    perform set_config('emc.growth_outcome', 'awarded', true);
    return 0;
  end if;

  v_today := public.growth_today();

  if p_source = 'workout' then
    select character_id, bank_pool into v_log_character, v_bank
    from public.workout_logs where id = p_source_id for update;
    if not found or v_log_character <> p_character_id then
      raise exception 'Workout log not found';
    end if;
    v_pool := case when v_bank = 'constitution' then 'constitution' else 'physical' end;
    v_unit := v_cfg.points_per_prescribed_workout;
  elsif p_source = 'goal' then
    select g.character_id, g.category, gl.completed_on
      into v_goal_character, v_category, v_completed
    from public.goal_logs gl
    join public.goals g on g.id = gl.goal_id
    where gl.id = p_source_id
    for update of gl;
    if not found or v_goal_character <> p_character_id then
      raise exception 'Goal log not found';
    end if;
    v_pool := case v_category
      when 'constitution' then 'constitution'
      when 'charisma' then 'social'
      else 'mental'
    end;
    v_unit := v_cfg.points_per_goal;
    p_event_date := v_completed;
  elsif p_source = 'attendance' then
    select s.session_date into v_session_day
    from public.session_attendance a
    join public.sessions s on s.id = a.session_id
    where a.id = p_source_id and a.character_id = p_character_id;
    if v_session_day is not null then
      p_event_date := v_session_day;
    end if;
    v_pool := 'free';
    v_unit := v_cfg.attendance_points;
    v_exempt := true;
    v_cap := false;
  elsif p_source = 'checkin' then
    v_pool := 'free';
    v_unit := v_cfg.checkin_completion_growth;
    v_touch := false;
  else
    v_pool := coalesce(nullif(current_setting('emc.award_pool', true), ''), 'free');
    v_unit := coalesce(nullif(current_setting('emc.award_unit', true), '')::int, 0);
    v_cap := current_setting('emc.award_cap', true) = 'on';
    v_exempt := not v_cap;
    v_touch := false;
    if v_pool not in ('physical', 'constitution', 'mental', 'social', 'free') then
      raise exception 'Unknown point pool';
    end if;
  end if;

  if p_event_date is null then
    perform set_config('emc.growth_outcome', 'before_launch', true);
    return 0;
  end if;

  if p_event_date < v_cfg.growth_launch_date then
    perform set_config('emc.growth_outcome', 'before_launch', true);
    return 0;
  end if;
  if not public.growth_open_for(p_character_id, p_event_date) then
    perform set_config('emc.growth_outcome', 'not_cohort', true);
    return 0;
  end if;

  if p_event_date > v_today then
    raise exception 'Future workout dates are rejected';
  end if;

  if p_source = 'workout' and p_event_date < v_today - v_cfg.backfill_days then
    perform set_config('emc.progression_write', 'on', true);
    update public.workout_logs set points_awarded = 0, status = 'none' where id = p_source_id;
    perform set_config('emc.progression_write', 'off', true);
    perform set_config('emc.growth_outcome', 'window', true);
    return 0;
  end if;
  if p_source = 'goal' and p_event_date < v_today - v_cfg.goal_backfill_days then
    perform set_config('emc.progression_write', 'on', true);
    update public.goal_logs set points_awarded = 0, status = 'none' where id = p_source_id;
    perform set_config('emc.progression_write', 'off', true);
    perform set_config('emc.growth_outcome', 'window', true);
    return 0;
  end if;
  if p_source = 'attendance' and p_event_date < v_today - v_cfg.backfill_days then
    perform set_config('emc.progression_write', 'on', true);
    update public.session_attendance set award_status = 'none' where id = p_source_id;
    perform set_config('emc.progression_write', 'off', true);
    perform set_config('emc.growth_outcome', 'window', true);
    return 0;
  end if;

  if v_unit is null or v_unit <= 0 then
    perform set_config('emc.growth_outcome', 'capped', true);
    return 0;
  end if;

  if p_event_date < v_cfg.cohort_start then
    v_week_start := v_cfg.cohort_start;
    v_week_num := 0;
  else
    v_week_num := ((p_event_date - v_cfg.cohort_start) / 7) + 1;
    v_week_start := v_cfg.cohort_start + ((v_week_num - 1) * 7);
  end if;

  select coalesce(sum(points_awarded), 0)::int into v_awarded_total
  from public.attribute_point_ledger
  where character_id = p_character_id and points_awarded > 0 and reversed_at is null;

  if v_awarded_total >= v_cfg.point_buy_budget then
    select id into v_bonus
    from public.post_cap_bonuses
    where enabled
      and (pool = v_pool or pool = 'any')
      and (v_pool <> 'constitution' or con_tied or pool = 'constitution')
    order by case when pool = v_pool then 0 else 1 end, name
    limit 1;
    if v_bonus is not null and p_source_id is not null and not exists (
      select 1 from public.character_bonuses where source = p_source and source_id = p_source_id
    ) then
      insert into public.character_bonuses (character_id, bonus_id, source, source_id)
      values (p_character_id, v_bonus, p_source, p_source_id);
      perform public.write_award_audit(p_character_id, 'bonus', v_pool, 0, p_reason);
    end if;
    if v_touch then
      perform set_config('emc.progression_write', 'on', true);
      if p_source = 'workout' then
        update public.workout_logs set points_awarded = 0, status = 'bonus' where id = p_source_id;
      elsif p_source = 'goal' then
        update public.goal_logs set points_awarded = 0, status = 'bonus' where id = p_source_id;
      elsif p_source = 'attendance' then
        update public.session_attendance set award_status = 'bonus' where id = p_source_id;
      end if;
      perform set_config('emc.progression_write', 'off', true);
    end if;
    perform set_config('emc.growth_outcome', 'capped', true);
    return 0;
  end if;

  v_weekly_cap := v_cfg.weekly_point_cap;
  v_pool_cap := v_cfg.pool_point_cap;
  if v_week_num >= 8 and v_awarded_total < floor(v_cfg.point_buy_budget * v_week_num / 16.0)::int then
    v_weekly_cap := v_weekly_cap + v_cfg.catchup_bonus;
    v_pool_cap := v_pool_cap + v_cfg.catchup_bonus;
  end if;

  if v_cap then
    select coalesce(sum(points_awarded), 0)::int into v_week_used
    from public.attribute_point_ledger
    where character_id = p_character_id
      and points_awarded > 0
      and reversed_at is null
      and counts_toward_cap
      and week_start = v_week_start;
    select coalesce(sum(points_awarded), 0)::int into v_pool_used
    from public.attribute_point_ledger
    where character_id = p_character_id
      and points_awarded > 0
      and reversed_at is null
      and counts_toward_cap
      and pool = v_pool
      and week_start = v_week_start;
    v_award := least(v_unit, v_weekly_cap - v_week_used, v_pool_cap - v_pool_used, v_cfg.point_buy_budget - v_awarded_total);
  else
    v_award := least(v_unit, v_cfg.point_buy_budget - v_awarded_total);
  end if;

  if v_award is null or v_award <= 0 then
    if v_touch then
      perform set_config('emc.progression_write', 'on', true);
      if p_source = 'workout' then
        update public.workout_logs set points_awarded = 0, status = 'none' where id = p_source_id;
      elsif p_source = 'goal' then
        update public.goal_logs set points_awarded = 0, status = 'none' where id = p_source_id;
      elsif p_source = 'attendance' then
        update public.session_attendance set award_status = 'none' where id = p_source_id;
      end if;
      perform set_config('emc.progression_write', 'off', true);
    end if;
    perform set_config('emc.growth_outcome', 'capped', true);
    return 0;
  end if;

  perform set_config('emc.progression_write', 'on', true);
  if v_pool = 'physical' then
    update public.characters set physical_points = physical_points + v_award where id = p_character_id;
  elsif v_pool = 'constitution' then
    update public.characters set constitution_points = constitution_points + v_award where id = p_character_id;
  elsif v_pool = 'mental' then
    update public.characters set mental_points = mental_points + v_award where id = p_character_id;
  elsif v_pool = 'social' then
    update public.characters set social_points = social_points + v_award where id = p_character_id;
  else
    update public.characters set free_points = free_points + v_award where id = p_character_id;
  end if;

  insert into public.attribute_point_ledger (
    character_id, source, source_id, points_awarded, attribute_target, pool, reason, status,
    week_start, session_start, counts_toward_cap
  ) values (
    p_character_id, p_source, p_source_id, v_award, v_pool, v_pool, p_reason, 'awarded',
    v_week_start, v_week_start, v_cap
  );

  if p_source = 'workout' then
    update public.workout_logs set points_awarded = v_award, status = 'awarded' where id = p_source_id;
    select public.company_calendar_date(created_at) into v_created
    from public.workout_logs where id = p_source_id;
    if p_event_date = v_cfg.dedication_date and v_created <= v_cfg.dedication_log_by then
      v_extra := least(v_award, v_cfg.point_buy_budget - (v_awarded_total + v_award));
      if v_extra > 0 and not exists (
        select 1 from public.attribute_point_ledger
        where source = 'dedication' and source_id = p_source_id and reversed_at is null and points_awarded > 0
      ) then
        if v_pool = 'physical' then
          update public.characters set physical_points = physical_points + v_extra where id = p_character_id;
        elsif v_pool = 'constitution' then
          update public.characters set constitution_points = constitution_points + v_extra where id = p_character_id;
        else
          update public.characters set free_points = free_points + v_extra where id = p_character_id;
        end if;
        insert into public.attribute_point_ledger (
          character_id, source, source_id, points_awarded, attribute_target, pool, reason, status,
          week_start, session_start, counts_toward_cap
        ) values (
          p_character_id, 'dedication', p_source_id, v_extra, v_pool, v_pool, 'January 1', 'awarded',
          v_week_start, v_week_start, false
        );
      end if;
    end if;
  elsif p_source = 'goal' then
    update public.goal_logs set points_awarded = v_award, status = 'awarded' where id = p_source_id;
  elsif p_source = 'attendance' then
    update public.session_attendance set award_status = 'awarded' where id = p_source_id;
  end if;
  perform public.write_award_audit(p_character_id, p_source, v_pool, v_award, p_reason);
  perform set_config('emc.progression_write', 'off', true);
  perform set_config('emc.growth_outcome', 'awarded', true);
  return v_award;
end;
$$;

-- Medal hook. Replaced once the catalog exists. Does nothing until then.
create or replace function public.after_qualifying_log(
  p_character_id uuid,
  p_kind text,
  p_log_id uuid,
  p_event_date date,
  p_bad_day boolean
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('emc.welcome_back', 'off', true);
  return;
end;
$$;

create or replace function public.seal_player_growth(p_character_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.attribute_point_ledger%rowtype;
  v_guild uuid;
  v_day date;
  v_sum int := 0;
begin
  if not public.is_log_approver() then
    raise exception 'Staff role required';
  end if;
  select guild_id into v_guild from public.characters where id = p_character_id;
  if v_guild is null or not public.is_member(v_guild) then
    raise exception 'Character not found';
  end if;
  perform set_config('emc.progression_write', 'on', true);
  for v_row in
    select *
    from public.attribute_point_ledger
    where character_id = p_character_id
      and sealed_at is null
      and reversed_at is null
      and points_awarded > 0
    order by created_at
  loop
    v_day := public.ledger_event_date(v_row.source, v_row.source_id, v_row.created_at::date);
    if public.growth_open_for(p_character_id, v_day) then
      update public.attribute_point_ledger
      set sealed_at = now(), sealed_by = auth.uid()
      where id = v_row.id and sealed_at is null;
      v_sum := v_sum + v_row.points_awarded;
    end if;
  end loop;
  if v_sum > 0 then
    perform public.write_award_audit(p_character_id, 'seal', null, v_sum, 'Sealed');
  end if;
  perform set_config('emc.progression_write', 'off', true);
  return v_sum;
end;
$$;

create or replace function public.seal_squad_growth(p_squad_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_sum int := 0;
begin
  if not public.is_log_approver() then
    raise exception 'Staff role required';
  end if;
  for v_id in select id from public.characters where squad_id = p_squad_id loop
    v_sum := v_sum + public.seal_player_growth(v_id);
  end loop;
  return v_sum;
end;
$$;

create or replace function public.reverse_unsealed_growth(p_ledger_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.attribute_point_ledger%rowtype;
  v_guild uuid;
  v_balance int;
begin
  if not public.is_log_approver() then
    raise exception 'Staff role required';
  end if;
  if p_reason is null or length(btrim(p_reason)) = 0 then
    raise exception 'A reason is required';
  end if;
  select * into v_row from public.attribute_point_ledger where id = p_ledger_id for update;
  if not found then
    raise exception 'Ledger row not found';
  end if;
  if v_row.sealed_at is not null then
    raise exception 'Sealed Growth is fixed by hand';
  end if;
  if v_row.reversed_at is not null or v_row.points_awarded <= 0 then
    raise exception 'That Growth is already reversed';
  end if;
  select guild_id into v_guild from public.characters where id = v_row.character_id for update;
  if v_guild is null or not public.is_member(v_guild) then
    raise exception 'Not your company';
  end if;
  if v_row.pool = 'physical' then
    select physical_points into v_balance from public.characters where id = v_row.character_id;
  elsif v_row.pool = 'constitution' then
    select constitution_points into v_balance from public.characters where id = v_row.character_id;
  elsif v_row.pool = 'mental' then
    select mental_points into v_balance from public.characters where id = v_row.character_id;
  elsif v_row.pool = 'social' then
    select social_points into v_balance from public.characters where id = v_row.character_id;
  else
    select free_points into v_balance from public.characters where id = v_row.character_id;
  end if;
  if coalesce(v_balance, 0) < v_row.points_awarded then
    raise exception 'That Growth is already placed and must be fixed by hand';
  end if;
  perform set_config('emc.progression_write', 'on', true);
  if v_row.pool = 'physical' then
    update public.characters set physical_points = physical_points - v_row.points_awarded where id = v_row.character_id;
  elsif v_row.pool = 'constitution' then
    update public.characters set constitution_points = constitution_points - v_row.points_awarded where id = v_row.character_id;
  elsif v_row.pool = 'mental' then
    update public.characters set mental_points = mental_points - v_row.points_awarded where id = v_row.character_id;
  elsif v_row.pool = 'social' then
    update public.characters set social_points = social_points - v_row.points_awarded where id = v_row.character_id;
  else
    update public.characters set free_points = free_points - v_row.points_awarded where id = v_row.character_id;
  end if;
  update public.attribute_point_ledger
  set reversed_at = now(), reversed_by = auth.uid(), reverse_reason = btrim(p_reason)
  where id = v_row.id;
  perform public.write_award_audit(v_row.character_id, 'reverse', v_row.pool, v_row.points_awarded, btrim(p_reason));
  perform set_config('emc.progression_write', 'off', true);
end;
$$;

create or replace function public.approve_log(p_kind text, p_log_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_character uuid;
  v_guild uuid;
  v_status text;
  v_date date;
  v_awarded int := 0;
  v_source text;
begin
  if not public.is_log_approver() then
    raise exception 'Staff role required';
  end if;
  if p_kind = 'workout' then
    select character_id, status, date into v_character, v_status, v_date
    from public.workout_logs where id = p_log_id for update;
    v_source := 'workout';
  elsif p_kind = 'goal' then
    select character_id, status, completed_on into v_character, v_status, v_date
    from public.goal_logs where id = p_log_id for update;
    v_source := 'goal';
  elsif p_kind = 'checkin' then
    select a.character_id, a.award_status, coalesce(s.session_date, public.growth_today())
      into v_character, v_status, v_date
    from public.session_attendance a
    join public.sessions s on s.id = a.session_id
    where a.id = p_log_id
    for update of a;
    v_source := 'attendance';
  else
    raise exception 'Unknown activity';
  end if;
  if not found then
    raise exception 'Log not found';
  end if;
  select guild_id into v_guild from public.characters where id = v_character;
  if not public.is_member(v_guild) then
    raise exception 'Not your company';
  end if;
  if v_status is distinct from 'pending' then
    raise exception 'That log is not waiting for approval';
  end if;
  if not public.growth_open_for(v_character, v_date) then
    return public.character_impact(v_character) || jsonb_build_object(
      'kind', p_kind,
      'log_id', p_log_id,
      'points_delta', 0,
      'status', v_status,
      'growth_outcome', case
        when v_date < (select growth_launch_date from public.scoring_config where id = 1) then 'before_launch'
        else 'not_cohort'
      end
    );
  end if;

  perform set_config('emc.internal_award', 'on', true);
  v_awarded := public.award_attribute_points(v_character, v_source, p_log_id, v_date, 'Approved');
  perform set_config('emc.progression_write', 'on', true);
  update public.attribute_point_ledger
  set approved_by = auth.uid()
  where source = v_source and source_id = p_log_id and approved_by is null;
  perform public.write_award_audit(v_character, 'approval', null, v_awarded, 'Approved');
  perform set_config('emc.internal_award', 'off', true);
  perform set_config('emc.progression_write', 'off', true);

  return public.character_impact(v_character) || jsonb_build_object(
    'kind', p_kind,
    'log_id', p_log_id,
    'points_delta', v_awarded,
    'status', case when v_awarded > 0 then 'awarded' else 'none' end,
    'growth_outcome', current_setting('emc.growth_outcome', true)
  );
end;
$$;

create or replace function public.muster_grant(p_character_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guild uuid;
  v_week int;
  v_need int;
  v_awarded int;
  v_cfg public.scoring_config%rowtype;
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'Staff role required';
  end if;
  select * into v_cfg from public.scoring_config where id = 1;
  select guild_id into v_guild from public.characters where id = p_character_id for update;
  if not found or not public.is_member(v_guild) then
    raise exception 'Not your company';
  end if;
  if not public.growth_open_for(p_character_id, public.growth_today()) then
    raise exception 'Growth is not open for this player';
  end if;
  v_week := public.adventure_week(public.growth_today());
  if v_week is null or v_week < v_cfg.muster_week then
    raise exception 'Mustering Grant is not open yet';
  end if;
  if not exists (
    select 1 from public.session_attendance a
    where a.character_id = p_character_id
  ) then
    raise exception 'Mustering Grant is for someone still attending';
  end if;
  select coalesce(sum(points_awarded), 0)::int into v_awarded
  from public.attribute_point_ledger
  where character_id = p_character_id and points_awarded > 0 and reversed_at is null;
  v_need := v_cfg.point_buy_budget - v_awarded;
  if v_need <= 0 then
    return 0;
  end if;
  perform set_config('emc.progression_write', 'on', true);
  update public.characters set free_points = free_points + v_need where id = p_character_id;
  insert into public.attribute_point_ledger (
    character_id, source, points_awarded, pool, reason, status, approved_by, counts_toward_cap, sealed_at, sealed_by
  ) values (
    p_character_id, 'muster', v_need, 'free', 'Mustering Grant', 'awarded', auth.uid(), false, now(), auth.uid()
  );
  perform public.write_award_audit(p_character_id, 'muster', 'free', v_need, 'Mustering Grant');
  perform set_config('emc.progression_write', 'off', true);
  return v_need;
end;
$$;

revoke all on function public.ledger_event_date(text, uuid, date) from public, anon;
revoke all on function public.award_attribute_points(uuid, text, uuid, date, text) from public, anon, authenticated;
revoke all on function public.after_qualifying_log(uuid, text, uuid, date, boolean) from public, anon, authenticated;
revoke all on function public.seal_player_growth(uuid) from public, anon;
revoke all on function public.seal_squad_growth(uuid) from public, anon;
revoke all on function public.reverse_unsealed_growth(uuid, text) from public, anon;
revoke all on function public.approve_log(text, uuid) from public, anon;
revoke all on function public.muster_grant(uuid) from public, anon;

grant execute on function public.ledger_event_date(text, uuid, date) to authenticated;
grant execute on function public.seal_player_growth(uuid) to authenticated;
grant execute on function public.seal_squad_growth(uuid) to authenticated;
grant execute on function public.reverse_unsealed_growth(uuid, text) to authenticated;
grant execute on function public.approve_log(text, uuid) to authenticated;
grant execute on function public.muster_grant(uuid) to authenticated;

-- log_activity records bad_day inside the function and reports the growth outcome.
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
    v_objective := public.log_objective_progress(
      (p_payload->>'objective_id')::uuid,
      coalesce(nullif(p_payload->>'objective_amount', '')::int, 1),
      nullif(p_payload->>'notes', '')
    );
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

