-- Character claims. Disposable database only. @example.test accounts and made-up character names only.
-- Users: 91 holder (placeholder), 92 holder two (placeholder), 93 new player (no character),
-- 94 player with a level-0 character, 95 dm, 96 outsider player, 97 player in a squad.

-- authenticated cannot execute the internal helpers.
do $$
begin
  if has_function_privilege('authenticated', 'public._transfer_character_owner(uuid, uuid, boolean, text, uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._transfer_check(uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._is_placeholder_profile(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._claim_code_hash(text)', 'execute')
     or has_function_privilege('authenticated', 'public._claim_rate_limited(uuid)', 'execute')
  then
    raise exception 'authenticated can execute an internal claim helper';
  end if;
end $$;

insert into auth.users (id, email) values
  ('99999999-9999-4999-8999-999999999991', 'holder-one@example.test'),
  ('99999999-9999-4999-8999-999999999992', 'holder-two@example.test'),
  ('99999999-9999-4999-8999-999999999993', 'newplayer@example.test'),
  ('99999999-9999-4999-8999-999999999994', 'hasone@example.test'),
  ('99999999-9999-4999-8999-999999999995', 'claimdm@example.test'),
  ('99999999-9999-4999-8999-999999999996', 'outsider-claim@example.test'),
  ('99999999-9999-4999-8999-999999999997', 'squadded@example.test');

select set_config('emc.profile_admin', 'on', false);
update public.profiles set app_role = 'dm' where id = '99999999-9999-4999-8999-999999999995';
select set_config('emc.profile_admin', 'off', false);

insert into public.placeholder_profiles (profile_id) values
  ('99999999-9999-4999-8999-999999999991'),
  ('99999999-9999-4999-8999-999999999992')
on conflict do nothing;

begin;
select set_config('emc.character_create', 'on', true);
insert into public.characters (id, user_id, guild_id, name, strength, class, level) values
  ('99999999-9999-4999-8999-9999999999a1', '99999999-9999-4999-8999-999999999991', '11111111-1111-4111-8111-111111111111', 'Test Officer One', 15, 'Fighter', 2),
  ('99999999-9999-4999-8999-9999999999a2', '99999999-9999-4999-8999-999999999992', '11111111-1111-4111-8111-111111111111', 'Test Officer Two', 14, 'Rogue', 2),
  ('99999999-9999-4999-8999-9999999999a4', '99999999-9999-4999-8999-999999999994', '11111111-1111-4111-8111-111111111111', 'Test Recruit Zero', 8, null, 1),
  ('99999999-9999-4999-8999-9999999999a7', '99999999-9999-4999-8999-999999999997', '11111111-1111-4111-8111-111111111111', 'Test Squad Recruit', 8, null, 1);
commit;
update public.guild_memberships m set character_id = c.id
  from public.characters c where c.user_id = m.user_id and c.id::text like '99999999-%';
begin;
select set_config('emc.staff_write', 'on', true);
update public.characters set squad_id = (select id from public.squads order by name limit 1)
 where id = '99999999-9999-4999-8999-9999999999a7';
commit;

create temp table claim_codes (k text primary key, code text);
grant all on claim_codes to authenticated;

-- Players cannot read claim tables or call DM functions.
select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999993', false);
set role authenticated;
do $$
begin
  begin
    perform 1 from public.character_claims;
    raise exception 'player could select claims';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.character_claim_attempts;
    raise exception 'player could select attempts';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.placeholder_profiles) then raise exception 'player saw placeholders'; end if;
  if exists (select 1 from public.character_owner_audit) then raise exception 'player saw audit'; end if;
  begin
    perform public.dm_issue_character_claim('99999999-9999-4999-8999-9999999999a1');
    raise exception 'player issued a code';
  exception when others then
    if sqlerrm not ilike '%DM role required%' then raise; end if;
  end;
  begin
    perform public.dm_list_claimable_characters();
    raise exception 'player listed officers';
  exception when others then
    if sqlerrm not ilike '%DM role required%' then raise; end if;
  end;
  begin
    update public.characters set user_id = auth.uid() where id = '99999999-9999-4999-8999-9999999999a1';
  exception when others then null;
  end;
  if (select user_id from public.characters where id = '99999999-9999-4999-8999-9999999999a1')
     is distinct from '99999999-9999-4999-8999-999999999991' then
    raise exception 'player moved an officer directly';
  end if;
end $$;
reset role;

-- DM lists and issues codes. Reissue cancels the old code.
select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999995', false);
set role authenticated;
do $$
declare
  v_first text;
  v_second text;
begin
  if (select count(*) from public.dm_list_claimable_characters()
       where character_id in ('99999999-9999-4999-8999-9999999999a1', '99999999-9999-4999-8999-9999999999a2')) <> 2 then
    raise exception 'DM list is missing officers';
  end if;
  if exists (select 1 from public.dm_list_claimable_characters()
              where character_id = '99999999-9999-4999-8999-9999999999a4') then
    raise exception 'a player character is listed as claimable';
  end if;
  begin
    perform public.dm_issue_character_claim('99999999-9999-4999-8999-9999999999a4');
    raise exception 'code issued for a player character';
  exception when others then
    if sqlerrm not ilike '%already belongs to a player%' then raise; end if;
  end;
  v_first := public.dm_issue_character_claim('99999999-9999-4999-8999-9999999999a1')->>'code';
  v_second := public.dm_issue_character_claim('99999999-9999-4999-8999-9999999999a1')->>'code';
  if v_first !~ '^[A-Z2-9]{5}-[A-Z2-9]{5}$' then raise exception 'bad code format %', v_first; end if;
  if v_first = v_second then raise exception 'reissue returned the same code'; end if;
  insert into claim_codes values ('one_old', v_first), ('one', v_second);
  insert into claim_codes values ('two', public.dm_issue_character_claim('99999999-9999-4999-8999-9999999999a2')->>'code');
  if (select open_code_expires_at from public.dm_list_claimable_characters()
       where character_id = '99999999-9999-4999-8999-9999999999a1') < now() + interval '13 days' then
    raise exception 'code does not last 14 days';
  end if;
end $$;
reset role;

-- New player: cancelled code fails, current code claims, a second use fails with the same message.
select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999993', false);
set role authenticated;
do $$
declare
  r jsonb;
  v_msg text;
begin
  r := public.claim_character((select code from claim_codes where k = 'one_old'));
  if (r->>'ok')::boolean then raise exception 'cancelled code worked'; end if;
  v_msg := r->>'message';
  r := public.claim_character_preview(lower((select code from claim_codes where k = 'one')));
  if r->>'character_name' <> 'Test Officer One' or (r->>'has_character')::boolean then
    raise exception 'preview wrong: %', r;
  end if;
  r := public.claim_character(replace((select code from claim_codes where k = 'one'), '-', ' '));
  if not (r->>'ok')::boolean then raise exception 'claim failed: %', r; end if;
  if not public.owns_character('99999999-9999-4999-8999-9999999999a1') then raise exception 'not owner after claim'; end if;
  r := public.claim_character((select code from claim_codes where k = 'one'));
  if (r->>'ok')::boolean or r->>'message' <> v_msg then raise exception 'used code: %', r; end if;
end $$;
reset role;

do $$
begin
  if (select strength from public.characters where id = '99999999-9999-4999-8999-9999999999a1') <> 15
     or (select class from public.characters where id = '99999999-9999-4999-8999-9999999999a1') <> 'Fighter' then
    raise exception 'officer sheet changed during claim';
  end if;
  if (select character_id from public.guild_memberships where user_id = '99999999-9999-4999-8999-999999999993')
     is distinct from '99999999-9999-4999-8999-9999999999a1' then
    raise exception 'membership not linked';
  end if;
  if (select character_id from public.guild_memberships where user_id = '99999999-9999-4999-8999-999999999991') is not null then
    raise exception 'placeholder membership still linked';
  end if;
  if (select count(*) from public.character_owner_audit where character_id = '99999999-9999-4999-8999-9999999999a1' and method = 'claim_code') <> 1 then
    raise exception 'claim not audited';
  end if;
end $$;

-- Player with a character: no overwrite means nothing changes and the code stays open.
select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999994', false);
set role authenticated;
do $$
declare
  r jsonb;
begin
  r := public.claim_character_preview((select code from claim_codes where k = 'two'));
  if not (r->>'has_character')::boolean or r->>'current_character_name' <> 'Test Recruit Zero' then
    raise exception 'preview did not warn: %', r;
  end if;
  r := public.claim_character((select code from claim_codes where k = 'two'));
  if (r->>'ok')::boolean or not (r->>'needs_overwrite')::boolean then raise exception 'claimed without confirm: %', r; end if;
  if not public.owns_character('99999999-9999-4999-8999-9999999999a4') then raise exception 'lost character without confirm'; end if;
  r := public.claim_character((select code from claim_codes where k = 'two'), true);
  if not (r->>'ok')::boolean then raise exception 'overwrite failed: %', r; end if;
  if not public.owns_character('99999999-9999-4999-8999-9999999999a2') then raise exception 'not owner after overwrite'; end if;
  if public.owns_character('99999999-9999-4999-8999-9999999999a4') then raise exception 'still owns archived character'; end if;
end $$;
reset role;

do $$
begin
  if (select archived_at from public.characters where id = '99999999-9999-4999-8999-9999999999a4') is null then
    raise exception 'old character not archived';
  end if;
  if (select user_id from public.characters where id = '99999999-9999-4999-8999-9999999999a4')
     is distinct from '99999999-9999-4999-8999-999999999992' then
    raise exception 'archived character not parked on the holder';
  end if;
  if (select archived_from_user_id from public.characters where id = '99999999-9999-4999-8999-9999999999a4')
     is distinct from '99999999-9999-4999-8999-999999999994' then
    raise exception 'archive does not remember the player';
  end if;
  if (select count(*) from public.character_owner_audit where character_id = '99999999-9999-4999-8999-9999999999a4' and method = 'archive') <> 1 then
    raise exception 'archive not audited';
  end if;
  if (select count(*) from public.characters where id = '99999999-9999-4999-8999-9999999999a4') <> 1 then
    raise exception 'archived character was deleted';
  end if;
end $$;

-- DM sees no archived character as claimable. Email assign warns, then needs confirm.
select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999995', false);
set role authenticated;
do $$
declare
  r jsonb;
begin
  if exists (select 1 from public.dm_list_claimable_characters()
              where character_id = '99999999-9999-4999-8999-9999999999a4') then
    raise exception 'archived character listed';
  end if;
  begin
    perform public.dm_issue_character_claim('99999999-9999-4999-8999-9999999999a4');
    raise exception 'code issued for archived character';
  exception when others then
    if sqlerrm not ilike '%already belongs to a player%' then raise; end if;
  end;
end $$;
reset role;

-- Give holder one a fresh officer so the email path has something to assign.
begin;
select set_config('emc.character_create', 'on', true);
insert into public.characters (id, user_id, guild_id, name) values
  ('99999999-9999-4999-8999-9999999999b1', '99999999-9999-4999-8999-999999999991', '11111111-1111-4111-8111-111111111111', 'Test Officer Three');
commit;

-- A second officer already seated, so a confirmed replace can free the other seat.
insert into auth.users (id, email) values
  ('99999999-9999-4999-8999-999999999998', 'holder-three@example.test');
insert into public.placeholder_profiles (profile_id) values
  ('99999999-9999-4999-8999-999999999998');
begin;
select set_config('emc.character_create', 'on', true);
insert into public.characters (id, user_id, guild_id, name) values
  ('99999999-9999-4999-8999-9999999999b2', '99999999-9999-4999-8999-999999999998', '11111111-1111-4111-8111-111111111111', 'Test Officer Four');
commit;
begin;
select set_config('emc.staff_write', 'on', true);
update public.characters
   set squad_id = coalesce(
     (select id from public.squads order by name offset 1 limit 1),
     (select squad_id from public.characters where id = '99999999-9999-4999-8999-9999999999a7')
   )
 where id = '99999999-9999-4999-8999-9999999999b2';
commit;

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999995', false);
set role authenticated;
do $$
declare
  r jsonb;
  v_squad uuid;
begin
  select squad_id into v_squad from public.characters where id = '99999999-9999-4999-8999-9999999999b2';
  if v_squad is null then raise exception 'claimed officer has no squad'; end if;
  r := public.dm_preview_assign('99999999-9999-4999-8999-9999999999b1', 'nobody@example.test');
  if (r->>'found')::boolean then raise exception 'found a missing email'; end if;
  r := public.dm_preview_assign('99999999-9999-4999-8999-9999999999b1', 'holder-two@example.test');
  if (r->>'found')::boolean then raise exception 'placeholder offered as receiver'; end if;
  r := public.dm_preview_assign('99999999-9999-4999-8999-9999999999b1', ' NewPlayer@Example.Test ');
  if not (r->>'found')::boolean or not (r->>'has_character')::boolean then raise exception 'preview missed overwrite: %', r; end if;
  r := public.dm_assign_character('99999999-9999-4999-8999-9999999999b1', (r->>'profile_id')::uuid);
  if (r->>'ok')::boolean or not (r->>'needs_overwrite')::boolean then raise exception 'assigned without confirm'; end if;
  r := public.dm_preview_assign('99999999-9999-4999-8999-9999999999b2', 'squadded@example.test');
  if not (r->>'found')::boolean or not (r->>'has_character')::boolean
     or r->>'current_character_name' <> 'Test Squad Recruit' then
    raise exception 'preview should offer the squad player: %', r;
  end if;
  r := public.dm_assign_character('99999999-9999-4999-8999-9999999999b2', '99999999-9999-4999-8999-999999999997');
  if (r->>'ok')::boolean or not (r->>'needs_overwrite')::boolean then
    raise exception 'squad replace ran without confirm: %', r;
  end if;
  if (select squad_id from public.characters where id = '99999999-9999-4999-8999-9999999999a7') is null then
    raise exception 'seat freed before confirm';
  end if;
  r := public.dm_assign_character('99999999-9999-4999-8999-9999999999b2', '99999999-9999-4999-8999-999999999997', true);
  if not (r->>'ok')::boolean then raise exception 'squad replace failed: %', r; end if;
  if (select archived_at from public.characters where id = '99999999-9999-4999-8999-9999999999a7') is null
     or (select squad_id from public.characters where id = '99999999-9999-4999-8999-9999999999a7') is not null
     or (select user_id from public.characters where id = '99999999-9999-4999-8999-9999999999a7')
        is distinct from '99999999-9999-4999-8999-999999999998' then
    raise exception 'squad character was not archived off its seat';
  end if;
  if (select squad_id from public.characters where id = '99999999-9999-4999-8999-9999999999b2') is distinct from v_squad
     or (select user_id from public.characters where id = '99999999-9999-4999-8999-9999999999b2')
        is distinct from '99999999-9999-4999-8999-999999999997' then
    raise exception 'claimed sheet left its squad';
  end if;
  if (select count(*) from public.character_owner_audit
       where character_id = '99999999-9999-4999-8999-9999999999a7' and method = 'archive') <> 1 then
    raise exception 'squad archive not audited';
  end if;
  r := public.dm_assign_character('99999999-9999-4999-8999-9999999999b1', '99999999-9999-4999-8999-999999999996');
  if not (r->>'ok')::boolean then raise exception 'email assign failed: %', r; end if;
  if (select count(*) from public.character_owner_audit where character_id = '99999999-9999-4999-8999-9999999999b1' and method = 'dm_assign') <> 1 then
    raise exception 'assign not audited';
  end if;
end $$;
reset role;

-- Rate limit: five bad tries lock the player for 15 minutes.
select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999997', false);
set role authenticated;
do $$
declare
  i int;
begin
  for i in 1..5 loop
    perform public.claim_character('WRONG-CODE' || i);
  end loop;
  begin
    perform public.claim_character('WRONG-CODE6');
    raise exception 'no rate limit';
  exception when others then
    if sqlerrm not ilike '%Too many tries%' then raise; end if;
  end;
end $$;
reset role;

-- Direct owner change is still refused outside the claim functions.
do $$
begin
  update public.characters set user_id = '99999999-9999-4999-8999-999999999993' where id = '99999999-9999-4999-8999-9999999999a7';
  raise exception 'direct owner change worked';
exception when others then
  if sqlerrm not ilike '%owner cannot change%' then raise; end if;
end $$;
do $$
begin
  update public.characters set archived_at = now() where id = '99999999-9999-4999-8999-9999999999a7';
  raise exception 'direct archive worked';
exception when others then
  if sqlerrm not ilike '%Archive marks%' then raise; end if;
end $$;

-- Clean up so later suites see only their own test accounts.
reset role;
select set_config('request.jwt.claim.sub', '', false);
delete from public.character_claims where character_id::text like '99999999-%';
delete from public.character_owner_audit where character_id::text like '99999999-%';
-- Drop the sheets before the profiles. Otherwise ON DELETE SET NULL rewrites
-- archived_from_user_id, and the write guard refuses that outside a transfer.
delete from public.characters where id::text like '99999999-%';
delete from public.profiles where id::text like '99999999-%';
delete from auth.users where id::text like '99999999-%';

select 'character claims passed';
