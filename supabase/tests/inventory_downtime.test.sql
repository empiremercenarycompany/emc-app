-- Inventory logs, coin protection, and downtime stakes. Disposable database only.

insert into auth.users (id, email) values
  ('99999999-9999-4999-8999-999999999991', 'inv-player@example.test'),
  ('99999999-9999-4999-8999-999999999992', 'inv-dm@example.test');

select set_config('emc.profile_admin', 'on', false);
update public.profiles set app_role = 'dm' where id = '99999999-9999-4999-8999-999999999992';
select set_config('emc.profile_admin', 'off', false);

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999991', false);
set role authenticated;
select public.create_character('Inv', 'Player', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;

select set_config('emc.coin_write', 'on', false);
update public.characters
set play = jsonb_build_object(
  'gp', 14,
  'sp', 6,
  'cp', 3,
  'armorId', 'chain_mail',
  'weaponIds', jsonb_build_array('greatsword'),
  'gear', jsonb_build_array('Chain mail')
)
where user_id = '99999999-9999-4999-8999-999999999991';
select set_config('emc.coin_write', 'off', false);

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999991', false);
set role authenticated;

do $$
declare
  v_character uuid;
  v_item uuid;
  v_failed boolean := false;
begin
  select id into v_character from public.characters where user_id = '99999999-9999-4999-8999-999999999991';
  perform public.adopt_legacy_coins(v_character);
  if (select gp from public.coin_balance(v_character)) <> 14 then
    raise exception 'legacy coins were not adopted';
  end if;
  if (select play ->> 'armorId' from public.characters where id = v_character) <> 'chain_mail' then
    raise exception 'armor was lost during coin adoption';
  end if;

  begin
    update public.characters set play = play || jsonb_build_object('gp', 99) where id = v_character;
  exception
    when others then
      v_failed := true;
  end;
  if not v_failed then
    raise exception 'player coin edit should fail';
  end if;

  v_failed := false;
  begin
    perform public.record_coin_change(v_character, 'loot', 0, 0, 0, 5, 0, 'no', null);
  exception
    when others then
      v_failed := true;
  end;
  if not v_failed then
    raise exception 'player coin grant should fail';
  end if;

  select id into v_item from public.content_items where name = 'Torch';
  v_failed := false;
  begin
    perform public.add_catalog_item(v_character, v_item, 1);
  exception
    when others then
      v_failed := true;
  end;
  if not v_failed then
    raise exception 'player item add should fail';
  end if;

  perform public.submit_inventory_request(v_character, 'coin', jsonb_build_object('gp', 2, 'note', 'found'));

  v_failed := false;
  begin
    perform public.grant_downtime(v_character, 3, 'session');
  exception
    when others then
      v_failed := true;
  end;
  if not v_failed then
    raise exception 'player downtime grant should fail';
  end if;
end $$;

reset role;
select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999992', false);
set role authenticated;

do $$
declare
  v_character uuid;
  v_item uuid;
  v_goal uuid;
  v_request uuid;
  v_failed boolean := false;
begin
  select id into v_character from public.characters where user_id = '99999999-9999-4999-8999-999999999991';
  perform public.record_coin_change(v_character, 'loot', 0, 0, 0, 5, 0, 'staff grant', null);
  if (select gp from public.coin_balance(v_character)) <> 19 then
    raise exception 'staff coin grant did not land';
  end if;
  if (select (play ->> 'gp')::int from public.characters where id = v_character) <> 19 then
    raise exception 'play coins were not mirrored';
  end if;
  select id into v_item from public.content_items where name = 'Potion of healing';
  perform public.grant_character_item(v_character, v_item, 1, null);
  perform public.grant_downtime(v_character, 3, 'session');

  reset role;
  perform set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999991', false);
  set role authenticated;
  v_goal := public.open_downtime_goal(v_character, 'weapon_proficiency', 'Longsword');
  begin
    perform public.submit_downtime_request(v_goal, 1);
  exception
    when others then
      v_failed := true;
  end;
  if not v_failed then
    raise exception 'a 1-point downtime try should fail';
  end if;
  v_failed := false;
  v_request := public.submit_downtime_request(v_goal, 2);
  begin
    perform public.resolve_downtime_request(v_request, 15);
  exception
    when others then
      v_failed := true;
  end;
  if not v_failed then
    raise exception 'player resolve should fail';
  end if;

  reset role;
  perform set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999992', false);
  set role authenticated;
  perform public.resolve_downtime_request(v_request, 15);
  if (select successes from public.downtime_goals where id = v_goal) <> 1 then
    raise exception 'successful stake did not add a success';
  end if;
  if public.downtime_balance(v_character) <> 1 then
    raise exception 'stake was not spent';
  end if;

  v_failed := false;
  begin
    update public.coin_transactions set gp = 0 where character_id = v_character;
  exception
    when others then
      v_failed := true;
  end;
  if not v_failed then
    raise exception 'coin log should be append-only';
  end if;
end $$;

reset role;

select set_config('emc.ledger_purge', 'on', false);
delete from public.coin_transactions
where character_id in (
  select id from public.characters where user_id in (
    '99999999-9999-4999-8999-999999999991',
    '99999999-9999-4999-8999-999999999992'
  )
);
delete from public.inventory_events
where character_id in (
  select id from public.characters where user_id in (
    '99999999-9999-4999-8999-999999999991',
    '99999999-9999-4999-8999-999999999992'
  )
);
delete from public.downtime_ledger
where character_id in (
  select id from public.characters where user_id in (
    '99999999-9999-4999-8999-999999999991',
    '99999999-9999-4999-8999-999999999992'
  )
);
select set_config('emc.ledger_purge', 'off', false);
delete from auth.users
where id in (
  '99999999-9999-4999-8999-999999999991',
  '99999999-9999-4999-8999-999999999992'
);
