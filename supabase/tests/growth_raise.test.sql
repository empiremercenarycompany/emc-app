-- Growth raises through 20, officer scores of 16, and combined pools.
-- Disposable database only. Does not rewrite stored scores except through spend.

insert into auth.users (id, email) values
  ('88888888-8888-4888-8888-888888888881', 'raise-player@example.test'),
  ('88888888-8888-4888-8888-888888888882', 'raise-other@example.test');

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888881', false);
set role authenticated;
select public.create_character('Raise', 'Oak', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888882', false);
set role authenticated;
select public.create_character('Other', 'Elm', 'Cook', 'cook', 'insight', 'dwarf', 9, 8, 8, 8, 8, 10);
reset role;

do $$
begin
  if (select point_buy_max from public.scoring_config where id = 1) <> 15 then
    raise exception 'creation point_buy_max moved off 15';
  end if;
  if (select cost from public.point_buy_costs where score = 15) <> 9
     or (select cost from public.point_buy_costs where score = 16) <> 12
     or (select cost from public.point_buy_costs where score = 17) <> 15
     or (select cost from public.point_buy_costs where score = 18) <> 19
     or (select cost from public.point_buy_costs where score = 19) <> 23
     or (select cost from public.point_buy_costs where score = 20) <> 28
  then
    raise exception 'Growth cost rows are wrong';
  end if;
  if public.starting_array_valid(16, 9, 8, 8, 8, 8) then
    raise exception 'creation accepted a score of 16';
  end if;
end $$;

select set_config('emc.progression_write', 'on', false);
update public.characters
set dexterity = 16,
    physical_points = 1,
    constitution_points = 0,
    mental_points = 0,
    social_points = 0,
    free_points = 0
where user_id = '88888888-8888-4888-8888-888888888881';
select set_config('emc.progression_write', 'off', false);

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888881', false);
set role authenticated;
do $$
declare
  v_id uuid;
  v_impact jsonb;
  v_strength int;
  v_dex int;
begin
  select id into v_id from public.characters where user_id = auth.uid();
  v_impact := public.character_impact(v_id);
  if not exists (
    select 1
    from jsonb_array_elements(v_impact -> 'affordable_increases') item
    where item ->> 'ability' = 'strength' and (item ->> 'to')::int = 11
  ) then
    raise exception 'officer sheet with a 16 could not list a Strength raise';
  end if;

  perform public.spend_attribute_points(v_id, 11, 16, 8, 8, 8, 8);
  select strength, dexterity into v_strength, v_dex from public.characters where id = v_id;
  if v_strength <> 11 or v_dex <> 16 then
    raise exception 'raise with a standing 16 changed scores to % / %', v_strength, v_dex;
  end if;
end $$;
reset role;

select set_config('emc.progression_write', 'on', false);
update public.characters
set physical_points = 3
where user_id = '88888888-8888-4888-8888-888888888881';
select set_config('emc.progression_write', 'off', false);

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888881', false);
set role authenticated;
do $$
declare
  v_id uuid;
  v_dex int;
begin
  select id into v_id from public.characters where user_id = auth.uid();
  perform public.spend_attribute_points(v_id, 11, 17, 8, 8, 8, 8);
  select dexterity into v_dex from public.characters where id = v_id;
  if v_dex <> 17 then
    raise exception 'Growth did not raise 16 to 17, dexterity is %', v_dex;
  end if;
  if (select physical_points from public.characters where id = v_id) <> 0 then
    raise exception '16 to 17 did not cost 3 Growth';
  end if;
end $$;
reset role;

select set_config('emc.progression_write', 'on', false);
update public.characters
set strength = 14,
    physical_points = 1,
    free_points = 1
where user_id = '88888888-8888-4888-8888-888888888881';
select set_config('emc.progression_write', 'off', false);

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888881', false);
set role authenticated;
do $$
declare
  v_id uuid;
  v_item jsonb;
begin
  select id into v_id from public.characters where user_id = auth.uid();
  select item into v_item
  from jsonb_array_elements(public.character_impact(v_id) -> 'affordable_increases') item
  where item ->> 'ability' = 'strength';
  if v_item is null then
    raise exception 'combined pool raise was not listed';
  end if;
  if (v_item ->> 'cost')::int <> 2
     or (v_item ->> 'from_pool')::int <> 1
     or (v_item ->> 'from_free')::int <> 1
  then
    raise exception 'combined pool raise was priced %', v_item;
  end if;
  perform public.spend_attribute_points(v_id, 15, 17, 8, 8, 8, 8);
  if (select strength from public.characters where id = v_id) <> 15 then
    raise exception 'combined pools did not raise Strength';
  end if;
  if (select physical_points from public.characters where id = v_id) <> 0
     or (select free_points from public.characters where id = v_id) <> 0
  then
    raise exception 'combined pools did not spend both banks';
  end if;
end $$;
reset role;

select set_config('emc.progression_write', 'on', false);
update public.characters
set strength = 20,
    physical_points = 4
where user_id = '88888888-8888-4888-8888-888888888881';
select set_config('emc.progression_write', 'off', false);

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888881', false);
set role authenticated;
do $$
declare
  v_id uuid;
begin
  select id into v_id from public.characters where user_id = auth.uid();
  if exists (
    select 1
    from jsonb_array_elements(public.character_impact(v_id) -> 'affordable_increases') item
    where item ->> 'ability' = 'strength'
  ) then
    raise exception 'a score of 20 still listed a raise';
  end if;
  begin
    perform public.spend_attribute_points(v_id, 21, 17, 8, 8, 8, 8);
    raise exception 'raise past 20 succeeded';
  exception
    when others then
      if sqlerrm ilike '%raise past 20 succeeded%' then raise; end if;
  end;
  if (select strength from public.characters where id = v_id) <> 20 then
    raise exception 'a failed raise changed Strength';
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888882', false);
set role authenticated;
do $$
declare
  v_id uuid;
begin
  select id into v_id from public.characters where user_id = '88888888-8888-4888-8888-888888888881';
  begin
    perform public.spend_attribute_points(v_id, 20, 17, 8, 8, 8, 8);
    raise exception 'another player placed Growth';
  exception
    when others then
      if sqlerrm ilike '%another player placed Growth%' then raise; end if;
      if sqlerrm not ilike '%own Build%' then raise; end if;
  end;
end $$;
reset role;

do $$
declare
  v_config text[];
begin
  select p.proconfig into v_config
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'spend_attribute_points';
  if not ('search_path=public' = any (v_config)) then
    raise exception 'spend_attribute_points search_path is %', v_config;
  end if;
  select p.proconfig into v_config
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'character_impact';
  if not ('search_path=public' = any (v_config)) then
    raise exception 'character_impact search_path is %', v_config;
  end if;
  if has_function_privilege('anon', 'public.spend_attribute_points(uuid,integer,integer,integer,integer,integer,integer)', 'execute')
     or not has_function_privilege('authenticated', 'public.spend_attribute_points(uuid,integer,integer,integer,integer,integer,integer)', 'execute')
     or has_function_privilege('anon', 'public.character_impact(uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.character_impact(uuid)', 'execute')
  then
    raise exception 'Growth raise grants changed';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '88888888-8888-4888-8888-888888888881', false);
set role authenticated;
do $$
declare
  v_id uuid;
begin
  select id into v_id from public.characters where user_id = auth.uid();
  perform public.save_build_plan(v_id, 20, 17, 8, 8, 8, 8);
end $$;
reset role;

delete from public.award_audit
where actor_id in (
  '88888888-8888-4888-8888-888888888881',
  '88888888-8888-4888-8888-888888888882'
);
delete from auth.users
where id in (
  '88888888-8888-4888-8888-888888888881',
  '88888888-8888-4888-8888-888888888882'
);
