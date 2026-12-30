-- Growth raises may go up to 20. Character creation stays on the 8 to 15 point-buy table.
-- Costs 16 through 20 continue the existing +2 step that already applies at 14 and 15.
-- A raise may combine the ability pool with Attendance Growth.
-- Existing scores are not rewritten.

insert into public.point_buy_costs (score, cost) values
  (16, 11),
  (17, 13),
  (18, 15),
  (19, 17),
  (20, 19)
on conflict (score) do update set cost = excluded.cost;

update public.config_notes
set note = 'Growth raises stop at 20. Character creation still uses the 8 to 15 point-buy table. Costs 16 through 20 continue the +2 step from 14 and 15.'
where key = 'point_buy_above_15';

comment on column public.scoring_config.point_buy_max is
  'Character creation point-buy stays at 15. Growth raises use point_buy_costs through 20.';

alter table public.build_plans drop constraint if exists build_plans_strength_check;
alter table public.build_plans drop constraint if exists build_plans_dexterity_check;
alter table public.build_plans drop constraint if exists build_plans_constitution_check;
alter table public.build_plans drop constraint if exists build_plans_intelligence_check;
alter table public.build_plans drop constraint if exists build_plans_wisdom_check;
alter table public.build_plans drop constraint if exists build_plans_charisma_check;
alter table public.build_plans
  add constraint build_plans_strength_check check (strength between 8 and 20),
  add constraint build_plans_dexterity_check check (dexterity between 8 and 20),
  add constraint build_plans_constitution_check check (constitution between 8 and 20),
  add constraint build_plans_intelligence_check check (intelligence between 8 and 20),
  add constraint build_plans_wisdom_check check (wisdom between 8 and 20),
  add constraint build_plans_charisma_check check (charisma between 8 and 20);

create or replace function public.spend_attribute_points(
  p_character_id uuid,
  p_strength int,
  p_dexterity int,
  p_constitution int,
  p_intelligence int,
  p_wisdom int,
  p_charisma int
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.characters%rowtype;
  v_today date;
  v_open date;
  v_names text[] := array['strength','dexterity','constitution','intelligence','wisdom','charisma'];
  v_pools text[] := array['physical','physical','constitution','mental','mental','social'];
  v_old int[];
  v_new int[];
  v_ability text;
  v_pool text;
  v_need int;
  v_take int;
  v_from_pool int;
  v_from_free int;
  v_place public.build_placements%rowtype;
  i int;
begin
  select * into v_row from public.characters where id = p_character_id for update;
  if not found then
    raise exception 'Character not found';
  end if;
  if v_row.user_id is distinct from auth.uid() then
    raise exception 'The recruit places their own Build';
  end if;

  v_old := array[v_row.strength, v_row.dexterity, v_row.constitution, v_row.intelligence, v_row.wisdom, v_row.charisma];
  v_new := array[p_strength, p_dexterity, p_constitution, p_intelligence, p_wisdom, p_charisma];
  for i in 1..6 loop
    if v_old[i] < 8 or v_old[i] > 20 or v_new[i] < 8 or v_new[i] > 20 then
      raise exception 'Ability scores for a Growth raise stay between 8 and 20';
    end if;
    if public.point_buy_cost(v_old[i]) is null or public.point_buy_cost(v_new[i]) is null then
      raise exception 'That score has no Growth cost';
    end if;
  end loop;

  v_today := public.company_today();
  v_open := public.open_window_start(v_today);
  perform set_config('emc.progression_write', 'on', true);

  -- Refund provisional rows first, then finalized rows that have not locked.
  for i in 1..6 loop
    v_need := public.point_buy_cost(v_old[i]) - public.point_buy_cost(v_new[i]);
    if v_need <= 0 then
      continue;
    end if;
    v_ability := v_names[i];
    for v_place in
      select * from public.build_placements
      where character_id = p_character_id and ability = v_ability and remaining > 0
        and (
          status = 'provisional'
          or (status = 'finalized' and not public.placement_locked(session_start, v_today))
        )
      order by case when status = 'provisional' then 0 else 1 end, created_at desc
    loop
      exit when v_need <= 0;
      v_take := least(v_place.remaining, v_need);
      update public.build_placements set remaining = remaining - v_take where id = v_place.id;
      if v_place.pool = 'physical' then
        update public.characters set physical_points = physical_points + v_take where id = p_character_id;
      elsif v_place.pool = 'constitution' then
        update public.characters set constitution_points = constitution_points + v_take where id = p_character_id;
      elsif v_place.pool = 'mental' then
        update public.characters set mental_points = mental_points + v_take where id = p_character_id;
      elsif v_place.pool = 'social' then
        update public.characters set social_points = social_points + v_take where id = p_character_id;
      else
        update public.characters set free_points = free_points + v_take where id = p_character_id;
      end if;
      insert into public.attribute_point_ledger (character_id, source, points_awarded, pool, attribute_target, reason, status, session_start)
      values (p_character_id, 'spend', v_take, v_place.pool, v_ability, 'Refund', 'awarded', v_open);
      perform public.write_award_audit(p_character_id, 'spend', v_place.pool, v_take, 'Refund to ' || v_place.pool);
      v_need := v_need - v_take;
    end loop;
    if v_need > 0 then
      if exists (
        select 1 from public.build_placements
        where character_id = p_character_id and ability = v_ability and remaining > 0
          and status = 'finalized'
          and public.placement_locked(session_start, v_today)
      ) then
        raise exception 'That part of your Build is locked. It set when this session started.';
      end if;
      raise exception 'That came with your background and stays.';
    end if;
  end loop;

  select * into v_row from public.characters where id = p_character_id;

  for i in 1..6 loop
    v_need := public.point_buy_cost(v_new[i]) - public.point_buy_cost(v_old[i]);
    if v_need <= 0 then
      continue;
    end if;
    v_ability := v_names[i];
    v_pool := v_pools[i];
    if v_pool = 'physical' then
      v_from_pool := least(v_need, v_row.physical_points);
    elsif v_pool = 'constitution' then
      v_from_pool := least(v_need, v_row.constitution_points);
    elsif v_pool = 'mental' then
      v_from_pool := least(v_need, v_row.mental_points);
    else
      v_from_pool := least(v_need, v_row.social_points);
    end if;
    v_from_free := v_need - v_from_pool;
    if v_row.free_points < v_from_free then
      raise exception 'Not enough ready to place for that Build';
    end if;
    if v_from_pool > 0 then
      if v_pool = 'physical' then
        update public.characters set physical_points = physical_points - v_from_pool where id = p_character_id;
      elsif v_pool = 'constitution' then
        update public.characters set constitution_points = constitution_points - v_from_pool where id = p_character_id;
      elsif v_pool = 'mental' then
        update public.characters set mental_points = mental_points - v_from_pool where id = p_character_id;
      else
        update public.characters set social_points = social_points - v_from_pool where id = p_character_id;
      end if;
      insert into public.build_placements (character_id, ability, pool, remaining, session_start, status)
      values (p_character_id, v_ability, v_pool, v_from_pool, v_open, 'provisional');
      insert into public.attribute_point_ledger (character_id, source, points_awarded, pool, attribute_target, reason, status, session_start)
      values (p_character_id, 'spend', -v_from_pool, v_pool, v_ability, 'Build', 'awarded', v_open);
      perform public.write_award_audit(p_character_id, 'spend', v_pool, -v_from_pool, 'Placed on ' || v_ability);
    end if;
    if v_from_free > 0 then
      update public.characters set free_points = free_points - v_from_free where id = p_character_id;
      insert into public.build_placements (character_id, ability, pool, remaining, session_start, status)
      values (p_character_id, v_ability, 'free', v_from_free, v_open, 'provisional');
      insert into public.attribute_point_ledger (character_id, source, points_awarded, pool, attribute_target, reason, status, session_start)
      values (p_character_id, 'spend', -v_from_free, 'free', v_ability, 'Build', 'awarded', v_open);
      perform public.write_award_audit(p_character_id, 'spend', 'free', -v_from_free, 'Placed on ' || v_ability);
    end if;
    select * into v_row from public.characters where id = p_character_id;
  end loop;

  update public.characters
  set strength = p_strength,
      dexterity = p_dexterity,
      constitution = p_constitution,
      intelligence = p_intelligence,
      wisdom = p_wisdom,
      charisma = p_charisma
  where id = p_character_id;

  perform set_config('emc.progression_write', 'off', true);
  return public.character_impact(p_character_id);
end;
$$;

create or replace function public.character_impact(p_character_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.characters%rowtype;
  v_names text[] := array['strength','dexterity','constitution','intelligence','wisdom','charisma'];
  v_pools text[] := array['physical','physical','constitution','mental','mental','social'];
  v_scores int[];
  v_balances int[];
  v_list jsonb := '[]'::jsonb;
  v_cost int;
  v_from_pool int;
  v_from_free int;
  v_build int;
  v_free int;
  i int;
begin
  select * into v_row from public.characters where id = p_character_id;
  if not found then
    raise exception 'Character not found';
  end if;
  if v_row.user_id is distinct from auth.uid()
     and not (public.is_dm() or public.is_admin() or public.is_curator())
  then
    raise exception 'Not allowed';
  end if;

  v_scores := array[
    v_row.strength, v_row.dexterity, v_row.constitution,
    v_row.intelligence, v_row.wisdom, v_row.charisma
  ];
  v_balances := array[
    v_row.physical_points, v_row.physical_points, v_row.constitution_points,
    v_row.mental_points, v_row.mental_points, v_row.social_points
  ];
  v_free := v_row.free_points;
  select coalesce(sum(points_awarded), 0)::int into v_build
  from public.attribute_point_ledger
  where character_id = p_character_id and points_awarded > 0;

  for i in 1..6 loop
    if v_scores[i] < 8 or v_scores[i] >= 20 then
      continue;
    end if;
    if public.point_buy_cost(v_scores[i]) is null or public.point_buy_cost(v_scores[i] + 1) is null then
      continue;
    end if;
    v_cost := public.point_buy_cost(v_scores[i] + 1) - public.point_buy_cost(v_scores[i]);
    v_from_pool := least(v_cost, greatest(v_balances[i], 0));
    v_from_free := v_cost - v_from_pool;
    if v_from_free > v_free then
      continue;
    end if;
    v_list := v_list || jsonb_build_array(jsonb_build_object(
      'ability', v_names[i],
      'from', v_scores[i],
      'to', v_scores[i] + 1,
      'cost', v_cost,
      'pool', case when v_from_pool > 0 then v_pools[i] else 'free' end,
      'from_pool', v_from_pool,
      'from_free', v_from_free
    ));
  end loop;

  return jsonb_build_object(
    'character_id', v_row.id,
    'unspent_after', jsonb_build_object(
      'physical', v_row.physical_points,
      'constitution', v_row.constitution_points,
      'mental', v_row.mental_points,
      'social', v_row.social_points,
      'free', v_row.free_points
    ),
    'build_total', v_build,
    'affordable_increases', v_list,
    'scores', jsonb_build_object(
      'strength', v_row.strength,
      'dexterity', v_row.dexterity,
      'constitution', v_row.constitution,
      'intelligence', v_row.intelligence,
      'wisdom', v_row.wisdom,
      'charisma', v_row.charisma
    )
  );
end;
$$;

revoke all on function public.spend_attribute_points(uuid, int, int, int, int, int, int) from public, anon;
grant execute on function public.spend_attribute_points(uuid, int, int, int, int, int, int) to authenticated;
revoke all on function public.character_impact(uuid) from public, anon;
grant execute on function public.character_impact(uuid) to authenticated;
