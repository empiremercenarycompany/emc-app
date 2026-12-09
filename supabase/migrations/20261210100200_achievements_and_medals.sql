-- Not applied. Achievements and medals. Hidden rows stay unreadable until earned.
-- Every seeded medal uses reward_kind none. Names are placeholders.
-- The tables already exist with uuid keys and no rows. This file adds columns.
-- slug is the stable text id (first_workout, and so on). The uuid primary key stays.

alter table public.achievements
  add column if not exists slug text,
  add column if not exists kind text not null default 'achievement',
  add column if not exists hidden boolean not null default false,
  add column if not exists enabled boolean not null default true,
  add column if not exists sort_order int not null default 0,
  add column if not exists reward_kind text not null default 'none',
  add column if not exists reward_payload jsonb not null default '{}'::jsonb,
  add column if not exists placeholder_name boolean not null default true,
  add column if not exists created_at timestamptz not null default now();

alter table public.achievements drop constraint if exists achievements_kind_check;
alter table public.achievements add constraint achievements_kind_check
  check (kind in ('medal', 'achievement'));
alter table public.achievements drop constraint if exists achievements_reward_kind_check;
alter table public.achievements add constraint achievements_reward_kind_check
  check (reward_kind in ('none', 'growth', 'buff', 'text'));
create unique index if not exists achievements_slug_key on public.achievements (slug);

alter table public.character_achievements
  add column if not exists id uuid not null default gen_random_uuid(),
  add column if not exists source_ref uuid,
  add column if not exists shout_out_at timestamptz,
  add column if not exists shout_out_by uuid references public.profiles (id);

create unique index if not exists idx_character_achievements_id on public.character_achievements (id);
create index if not exists idx_character_achievements_shout_out_by on public.character_achievements (shout_out_by);

alter table public.achievements enable row level security;
alter table public.character_achievements enable row level security;

drop policy if exists achievements_select on public.achievements;
create policy achievements_select on public.achievements
  for select to authenticated
  using (
    public.is_dm()
    or public.is_admin()
    or public.is_curator()
    or exists (
      select 1
      from public.character_achievements ca
      join public.characters c on c.id = ca.character_id
      where ca.achievement_id = achievements.id
        and c.user_id = (select auth.uid())
    )
  );

drop policy if exists achievements_insert on public.achievements;
create policy achievements_insert on public.achievements
  for insert to authenticated
  with check (public.is_dm() or public.is_admin());

drop policy if exists achievements_update on public.achievements;
create policy achievements_update on public.achievements
  for update to authenticated
  using (public.is_dm() or public.is_admin())
  with check (public.is_dm() or public.is_admin());

drop policy if exists character_achievements_select on public.character_achievements;
create policy character_achievements_select on public.character_achievements
  for select to authenticated
  using (
    public.is_dm()
    or public.is_admin()
    or public.is_curator()
    or character_id in (
      select c.id from public.characters c where c.user_id = (select auth.uid())
    )
  );

drop policy if exists character_achievements_update on public.character_achievements;
create policy character_achievements_update on public.character_achievements
  for update to authenticated
  using (public.is_dm() or public.is_admin() or public.is_curator())
  with check (public.is_dm() or public.is_admin() or public.is_curator());

revoke all on public.achievements from public, anon;
revoke all on public.character_achievements from public, anon;
grant select on public.achievements to authenticated;
grant select, update on public.character_achievements to authenticated;

insert into public.achievements (slug, name, description, kind, hidden, enabled, sort_order, reward_kind, placeholder_name)
values
  ('first_workout', 'First Watch', 'You logged a workout.', 'medal', false, true, 1, 'none', false),
  ('first_checkin', 'Iron Standard', 'You filed a Friday check-in.', 'medal', false, true, 2, 'none', false),
  ('welcome_back', 'Shieldmate''s Oath', 'You logged again after a quiet week.', 'medal', false, true, 3, 'none', false),
  ('bad_day_done', 'Vanguard''s March', 'You did the minimum on a hard day.', 'medal', false, true, 4, 'none', false),
  ('squad_all_checked_in', 'Bleakspire Veteran', 'Everyone in your squad filed the Friday check-in.', 'medal', false, true, 5, 'none', false),
  ('dedication', 'Dedication', 'You logged a workout on the first day.', 'achievement', true, true, 100, 'none', true)
on conflict (slug) do nothing;

create or replace function public.activity_monday(p_day date)
returns date
language sql
immutable
set search_path = public
as $$
  select p_day - (extract(isodow from p_day)::int - 1);
$$;

create or replace function public.activity_mondays(p_character_id uuid)
returns setof date
language sql
stable
security definer
set search_path = public
as $$
  with launch as (
    select growth_launch_date as day from public.scoring_config where id = 1
  )
  select distinct public.activity_monday(w.date)
  from public.workout_logs w, launch
  where w.character_id = p_character_id and w.date >= launch.day
  union
  select distinct public.activity_monday(g.completed_on)
  from public.goal_logs g, launch
  where g.character_id = p_character_id and g.completed_on >= launch.day
  union
  select distinct public.activity_monday(c.week_start)
  from public.weekly_checkins c, launch
  where c.character_id = p_character_id and (c.week_start + 6) >= launch.day
  union
  select distinct public.activity_monday(s.session_date)
  from public.session_attendance a
  join public.sessions s on s.id = a.session_id
  cross join launch
  where a.character_id = p_character_id
    and s.session_date is not null
    and s.session_date >= launch.day;
$$;

create or replace function public.weeks_showed_up(p_character_id uuid)
returns int
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner from public.characters where id = p_character_id;
  if v_owner is null then
    return 0;
  end if;
  if v_owner is distinct from auth.uid() and not (public.is_dm() or public.is_admin() or public.is_curator() or public.is_log_approver()) then
    raise exception 'Staff role required';
  end if;
  return (select count(*)::int from public.activity_mondays(p_character_id));
end;
$$;

create or replace function public.recent_show_up_days(p_character_id uuid)
returns int
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_today date := public.growth_today();
  v_launch date;
begin
  select user_id into v_owner from public.characters where id = p_character_id;
  if v_owner is null then
    return 0;
  end if;
  if v_owner is distinct from auth.uid() and not (public.is_dm() or public.is_admin() or public.is_curator() or public.is_log_approver()) then
    raise exception 'Staff role required';
  end if;
  select growth_launch_date into v_launch from public.scoring_config where id = 1;
  return (
    select count(distinct day)::int
    from (
      select w.date as day
      from public.workout_logs w
      where w.character_id = p_character_id
        and w.date between v_today - 6 and v_today
        and w.date >= v_launch
      union
      select g.completed_on
      from public.goal_logs g
      where g.character_id = p_character_id
        and g.completed_on between v_today - 6 and v_today
        and g.completed_on >= v_launch
    ) days
  );
end;
$$;

create or replace function public.returning_after_miss(p_character_id uuid, p_event_date date)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_first date;
  v_this date;
  v_week date;
begin
  if p_event_date is null then
    return false;
  end if;
  v_this := public.activity_monday(p_event_date);
  select min(activity_mondays) into v_first from public.activity_mondays(p_character_id);
  if v_first is null or v_this <= v_first then
    return false;
  end if;
  v_week := v_first + 7;
  while v_week < v_this loop
    if not exists (
      select 1 from public.activity_mondays(p_character_id) mondays
      where mondays.activity_mondays = v_week
    ) then
      return true;
    end if;
    v_week := v_week + 7;
  end loop;
  return false;
end;
$$;

create or replace function public.grant_achievement(
  p_character_id uuid,
  p_achievement_id text,
  p_source_ref uuid,
  p_event_date date default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.achievements%rowtype;
  v_id uuid;
  v_day date;
  v_amount int;
  v_pool text;
  v_cap boolean;
  v_buff text;
begin
  if auth.uid() is not null
     and not (public.is_dm() or public.is_admin() or public.is_curator())
     and current_setting('emc.internal_award', true) is distinct from 'on'
     and session_user is distinct from 'postgres'
  then
    raise exception 'Staff role required';
  end if;
  select * into v_row from public.achievements where slug = p_achievement_id and enabled;
  if not found then
    return null;
  end if;
  v_day := coalesce(p_event_date, public.growth_today());
  if not public.growth_open_for(p_character_id, v_day) then
    return null;
  end if;
  insert into public.character_achievements (character_id, achievement_id, source_ref)
  values (p_character_id, v_row.id, p_source_ref)
  on conflict (character_id, achievement_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id
    from public.character_achievements
    where character_id = p_character_id and achievement_id = v_row.id;
    return v_id;
  end if;

  if v_row.reward_kind = 'growth' then
    v_amount := coalesce((v_row.reward_payload->>'amount')::int, 0);
    v_pool := coalesce(v_row.reward_payload->>'pool', 'free');
    v_cap := coalesce((v_row.reward_payload->>'count_toward_cap')::boolean, false);
    if v_amount > 0 then
      perform set_config('emc.award_unit', v_amount::text, true);
      perform set_config('emc.award_pool', v_pool, true);
      perform set_config('emc.award_cap', case when v_cap then 'on' else 'off' end, true);
      perform set_config('emc.internal_award', 'on', true);
      perform public.award_attribute_points(
        p_character_id, 'achievement', v_id, v_day, v_row.name
      );
      perform set_config('emc.internal_award', 'off', true);
    end if;
  elsif v_row.reward_kind = 'buff' then
    v_buff := v_row.reward_payload->>'buff_id';
    if v_buff is not null and exists (select 1 from public.buff_catalog where id = v_buff and enabled) then
      insert into public.character_buffs (character_id, buff_id, note, awarded_by)
      values (p_character_id, v_buff, v_row.name, auth.uid());
    end if;
  end if;
  return v_id;
end;
$$;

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
declare
  v_cfg public.scoring_config%rowtype;
  v_created date;
begin
  perform set_config('emc.welcome_back', 'off', true);
  if p_event_date is null or not public.growth_open_for(p_character_id, p_event_date) then
    return;
  end if;
  perform set_config('emc.internal_award', 'on', true);
  if p_kind = 'workout' then
    if not exists (
      select 1 from public.workout_logs w
      join public.scoring_config s on s.id = 1
      where w.character_id = p_character_id
        and w.date >= s.growth_launch_date
        and w.id <> p_log_id
    ) then
      perform public.grant_achievement(p_character_id, 'first_workout', p_log_id, p_event_date);
    end if;
    if coalesce(p_bad_day, false) and not exists (
      select 1 from public.workout_logs w
      join public.scoring_config s on s.id = 1
      where w.character_id = p_character_id
        and w.bad_day
        and w.date >= s.growth_launch_date
        and w.id <> p_log_id
    ) then
      perform public.grant_achievement(p_character_id, 'bad_day_done', p_log_id, p_event_date);
    end if;
    select * into v_cfg from public.scoring_config where id = 1;
    select public.company_calendar_date(created_at) into v_created
    from public.workout_logs where id = p_log_id;
    if p_event_date = v_cfg.dedication_date and v_created <= v_cfg.dedication_log_by then
      perform public.grant_achievement(p_character_id, 'dedication', p_log_id, p_event_date);
    end if;
  end if;
  if public.returning_after_miss(p_character_id, p_event_date) then
    perform public.grant_achievement(p_character_id, 'welcome_back', p_log_id, p_event_date);
    perform set_config('emc.welcome_back', 'on', true);
  end if;
  perform set_config('emc.internal_award', 'off', true);
end;
$$;

create or replace function public.mark_shout_out(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_log_approver() then
    raise exception 'Staff role required';
  end if;
  update public.character_achievements
  set shout_out_at = now(), shout_out_by = auth.uid()
  where id = p_id and shout_out_at is null;
end;
$$;

revoke all on function public.activity_monday(date) from public, anon;
revoke all on function public.activity_mondays(uuid) from public, anon;
revoke all on function public.weeks_showed_up(uuid) from public, anon;
revoke all on function public.recent_show_up_days(uuid) from public, anon;
revoke all on function public.returning_after_miss(uuid, date) from public, anon;
revoke all on function public.grant_achievement(uuid, text, uuid, date) from public, anon, authenticated;
revoke all on function public.after_qualifying_log(uuid, text, uuid, date, boolean) from public, anon, authenticated;
revoke all on function public.mark_shout_out(uuid) from public, anon;

grant execute on function public.activity_monday(date) to authenticated;
grant execute on function public.activity_mondays(uuid) to authenticated;
grant execute on function public.weeks_showed_up(uuid) to authenticated;
grant execute on function public.recent_show_up_days(uuid) to authenticated;
grant execute on function public.returning_after_miss(uuid, date) to authenticated;
grant execute on function public.mark_shout_out(uuid) to authenticated;
