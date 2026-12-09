-- Not applied. A character keeps at least one goal. Constitution is a goal row too.
-- weekly_target and due_on are optional. Existing goals are not updated.

alter table public.goals
  add column if not exists weekly_target smallint
    check (weekly_target is null or weekly_target between 1 and 7),
  add column if not exists due_on date;

grant insert (weekly_target, due_on) on public.goals to authenticated;
grant update (weekly_target, due_on) on public.goals to authenticated;

create or replace function public.goals_keep_one()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (select 1 from public.characters where id = old.character_id) then
    return old;
  end if;
  if (select count(*) from public.goals where character_id = old.character_id) <= 1 then
    raise exception 'Keep at least one goal';
  end if;
  return old;
end;
$$;

drop trigger if exists goals_keep_one on public.goals;
create trigger goals_keep_one
  before delete on public.goals
  for each row execute function public.goals_keep_one();

create or replace function public.ensure_constitution_goal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_label text;
  v_id uuid;
begin
  if new.constitution_goal_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.constitution_goal_id is not distinct from old.constitution_goal_id then
    return new;
  end if;
  select label into v_label from public.constitution_goal_options where id = new.constitution_goal_id;
  if v_label is null then
    return new;
  end if;
  select id into v_id
  from public.goals
  where character_id = new.id
    and category = 'constitution'
    and parent_id is null
    and is_long_term = false
  order by created_at
  limit 1;
  if v_id is null then
    insert into public.goals (character_id, category, title, is_active)
    values (new.id, 'constitution', v_label, true);
  else
    update public.goals set title = v_label, is_active = true where id = v_id;
  end if;
  return new;
end;
$$;

drop trigger if exists characters_constitution_goal on public.characters;
create trigger characters_constitution_goal
  after insert or update of constitution_goal_id on public.characters
  for each row execute function public.ensure_constitution_goal();

create or replace function public.log_constitution_week()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_character uuid;
  v_option text;
  v_goal uuid;
  v_label text;
  v_week date;
  v_today date := public.growth_today();
begin
  select id, constitution_goal_id into v_character, v_option
  from public.characters where user_id = auth.uid();
  if v_character is null then
    raise exception 'Create a character first';
  end if;
  if v_option is null then
    raise exception 'Choose a Constitution goal first';
  end if;
  select label into v_label from public.constitution_goal_options where id = v_option;
  select id into v_goal
  from public.goals
  where character_id = v_character and category = 'constitution' and parent_id is null and is_long_term = false
  order by created_at
  limit 1;
  if v_goal is null then
    insert into public.goals (character_id, category, title, is_active)
    values (v_character, 'constitution', coalesce(v_label, 'Sleep and food'), true)
    returning id into v_goal;
  end if;
  v_week := public.activity_monday(v_today);
  insert into public.constitution_goal_weeks (character_id, option_id, week_start, marked_on)
  values (v_character, v_option, v_week, v_today)
  on conflict (character_id, week_start) do update
  set option_id = excluded.option_id, marked_on = excluded.marked_on;
  if exists (
    select 1 from public.goal_logs
    where goal_id = v_goal and completed_on >= v_week and completed_on < v_week + 7
  ) then
    return public.character_impact(v_character) || jsonb_build_object(
      'kind', 'goal',
      'status', 'none',
      'points_delta', 0,
      'growth_outcome', 'capped',
      'pool', 'constitution'
    );
  end if;
  return public.log_activity(
    'goal',
    jsonb_build_object('goal_id', v_goal, 'date', v_today, 'notes', 'Log this week')
  );
end;
$$;

revoke all on function public.goals_keep_one() from public, anon;
revoke all on function public.ensure_constitution_goal() from public, anon;
revoke all on function public.log_constitution_week() from public, anon;
grant execute on function public.goals_keep_one() to authenticated;
grant execute on function public.ensure_constitution_goal() to authenticated;
grant execute on function public.log_constitution_week() to authenticated;
