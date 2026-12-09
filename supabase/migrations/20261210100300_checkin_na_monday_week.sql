-- Not applied. A check-in with no goal in an area is not applicable, and that counts as met.
-- The stored week is always the Monday. The cutoff is Friday 23:59:59 America/Denver.
-- Existing check-in rows are not rewritten. One live row keyed to a Friday stays as it is.

alter table public.weekly_checkins
  add column if not exists wis_na boolean not null default false,
  add column if not exists int_na boolean not null default false,
  add column if not exists cha_na boolean not null default false;

drop function if exists public.submit_weekly_checkin(date, int, int, text, boolean, boolean, boolean, text, boolean);

create or replace function public.submit_weekly_checkin(
  p_week_start date,
  p_workouts int,
  p_bonus_count int,
  p_bonus_activities text,
  p_wis boolean,
  p_int boolean,
  p_cha boolean,
  p_note text,
  p_injury boolean,
  p_wis_na boolean default false,
  p_int_na boolean default false,
  p_cha_na boolean default false
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_character uuid;
  v_guild uuid;
  v_squad uuid;
  v_score int;
  v_id uuid;
  v_tz text;
  v_now timestamp;
  v_cutoff timestamp;
  v_today date;
  v_current_week date;
  v_week date;
  v_cfg public.scoring_config%rowtype;
  v_member uuid;
  v_size int;
  v_filed int;
begin
  select id, guild_id, squad_id into v_character, v_guild, v_squad
  from public.characters where user_id = auth.uid();
  if v_character is null then
    raise exception 'Create a character first';
  end if;
  if p_week_start is null then
    raise exception 'Choose a week';
  end if;
  select * into v_cfg from public.scoring_config where id = 1;
  v_tz := v_cfg.checkin_time_zone;
  v_now := timezone(v_tz, now());
  v_today := v_now::date;
  v_current_week := public.activity_monday(v_today);
  v_week := public.activity_monday(p_week_start);
  if v_week > v_current_week then
    raise exception 'That week has not started';
  end if;
  v_cutoff := (v_week + 5)::timestamp - interval '1 second';
  if v_now > v_cutoff and not public.is_log_approver() then
    raise exception 'Check-in is closed for that week';
  end if;
  v_score := public.checkin_score(
    p_workouts,
    coalesce(p_wis, false) or coalesce(p_wis_na, false),
    coalesce(p_int, false) or coalesce(p_int_na, false),
    coalesce(p_cha, false) or coalesce(p_cha_na, false)
  );
  insert into public.weekly_checkins (
    guild_id, character_id, squad_id, week_start, workouts, bonus_count, bonus_activities,
    wis, int_mark, cha, wis_na, int_na, cha_na, note, injury_sub, score
  ) values (
    v_guild, v_character, v_squad, v_week, p_workouts, coalesce(p_bonus_count, 0),
    nullif(p_bonus_activities, ''),
    coalesce(p_wis, false) and not coalesce(p_wis_na, false),
    coalesce(p_int, false) and not coalesce(p_int_na, false),
    coalesce(p_cha, false) and not coalesce(p_cha_na, false),
    coalesce(p_wis_na, false), coalesce(p_int_na, false), coalesce(p_cha_na, false),
    nullif(p_note, ''), coalesce(p_injury, false), v_score
  )
  on conflict (character_id, week_start) do update
  set
    squad_id = excluded.squad_id,
    workouts = excluded.workouts,
    bonus_count = excluded.bonus_count,
    bonus_activities = excluded.bonus_activities,
    wis = excluded.wis,
    int_mark = excluded.int_mark,
    cha = excluded.cha,
    wis_na = excluded.wis_na,
    int_na = excluded.int_na,
    cha_na = excluded.cha_na,
    note = excluded.note,
    injury_sub = excluded.injury_sub,
    score = excluded.score
  returning id into v_id;

  perform set_config('emc.internal_award', 'on', true);
  if public.growth_open_for(v_character, v_week + 4)
     and not exists (
       select 1 from public.weekly_checkins c
       where c.character_id = v_character
         and c.id <> v_id
         and (c.week_start + 4) >= v_cfg.growth_launch_date
     )
  then
    perform public.grant_achievement(v_character, 'first_checkin', v_id, v_week + 4);
  end if;

  if v_squad is not null and public.growth_open_for(v_character, v_week + 4) then
    select count(*) into v_size from public.characters where squad_id = v_squad;
    select count(distinct c.id) into v_filed
    from public.characters c
    join public.weekly_checkins k on k.character_id = c.id and k.week_start = v_week
    where c.squad_id = v_squad;
    if v_size >= 3 and v_filed = v_size then
      for v_member in select id from public.characters where squad_id = v_squad loop
        perform public.grant_achievement(v_member, 'squad_all_checked_in', v_id, v_week + 4);
      end loop;
    end if;
  end if;

  if v_cfg.checkin_completion_growth > 0 and public.growth_open_for(v_character, v_week + 4) then
    perform public.award_attribute_points(
      v_character, 'checkin', v_id, v_week + 4, 'Friday check-in'
    );
  end if;
  perform set_config('emc.internal_award', 'off', true);
  return v_id;
end;
$$;

revoke all on function public.submit_weekly_checkin(date, int, int, text, boolean, boolean, boolean, text, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.submit_weekly_checkin(date, int, int, text, boolean, boolean, boolean, text, boolean, boolean, boolean, boolean) to authenticated;
