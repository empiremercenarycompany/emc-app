-- Live DM dashboard. Disposable database only. Fictional names.

insert into auth.users (id, email) values
  ('99999999-9999-4999-8999-999999999901', 'dm-live@example.test'),
  ('99999999-9999-4999-8999-999999999902', 'player-live@example.test'),
  ('99999999-9999-4999-8999-999999999903', 'admin-live@example.test'),
  ('99999999-9999-4999-8999-999999999904', 'curator-live@example.test'),
  ('99999999-9999-4999-8999-999999999905', 'dm-other@example.test'),
  ('99999999-9999-4999-8999-999999999906', 'player-other-live@example.test');

select set_config('emc.profile_admin', 'on', false);
update public.profiles set app_role = 'dm' where id = '99999999-9999-4999-8999-999999999901';
update public.profiles set app_role = 'admin' where id = '99999999-9999-4999-8999-999999999903';
update public.profiles set app_role = 'curator' where id = '99999999-9999-4999-8999-999999999904';
update public.profiles set app_role = 'dm' where id = '99999999-9999-4999-8999-999999999905';
select set_config('emc.profile_admin', 'off', false);

insert into public.guilds (id, name, slug) values
  ('22222222-2222-4222-8222-222222222222', 'Other company', 'other-live');

delete from public.guild_memberships
where user_id = '99999999-9999-4999-8999-999999999905';

insert into public.guild_memberships (guild_id, user_id)
values ('22222222-2222-4222-8222-222222222222', '99999999-9999-4999-8999-999999999905');

insert into public.squads (id, guild_id, name) values
  ('99999999-9999-4999-8999-9999999999a1', '11111111-1111-4111-8111-111111111111', 'Test Squad'),
  ('99999999-9999-4999-8999-9999999999a2', '11111111-1111-4111-8111-111111111111', 'Night Squad');

insert into public.sessions (id, guild_id, squad_id, title, session_date, scheduled_at) values
  ('99999999-9999-4999-8999-9999999999b1', '11111111-1111-4111-8111-111111111111', '99999999-9999-4999-8999-9999999999a1', 'Copper Workshop', date '2032-01-03', timestamptz '2032-01-03 20:00:00+00'),
  ('99999999-9999-4999-8999-9999999999b2', '11111111-1111-4111-8111-111111111111', '99999999-9999-4999-8999-9999999999a2', 'Night Table', date '2032-01-03', timestamptz '2032-01-04 02:00:00+00'),
  ('99999999-9999-4999-8999-9999999999b3', '11111111-1111-4111-8111-111111111111', null, 'Open Table', date '2032-01-03', timestamptz '2032-01-03 20:00:00+00');

select set_config('emc.character_create', 'on', false);
insert into public.characters (id, user_id, guild_id, squad_id, name) values
  ('99999999-9999-4999-8999-9999999999c1', '99999999-9999-4999-8999-999999999902', '11111111-1111-4111-8111-111111111111', '99999999-9999-4999-8999-9999999999a1', 'Piper Vale'),
  ('99999999-9999-4999-8999-9999999999c2', '99999999-9999-4999-8999-999999999906', '11111111-1111-4111-8111-111111111111', '99999999-9999-4999-8999-9999999999a1', 'Rowan Mox');
select set_config('emc.character_create', 'off', false);

insert into public.session_attendance (session_id, character_id) values
  ('99999999-9999-4999-8999-9999999999b1', '99999999-9999-4999-8999-9999999999c1'),
  ('99999999-9999-4999-8999-9999999999b1', '99999999-9999-4999-8999-9999999999c2');

update public.dm_prep_intake_runtime
set write_secret_hash = encode(sha256(convert_to('prep-intake-secret', 'UTF8')), 'hex')
where id = 1;

do $$
declare
  v_result jsonb;
begin
  begin
    perform public.dm_prep_intake('short', 'FICTIONAL_FIXTURE', 'prep.docx', 'hash-a', encode('docx'::bytea, 'base64'), '{}'::jsonb, '[]'::jsonb, 'bad file', date '2032-01-03', array['Test Squad'], '1:00 PM');
    raise exception 'short secret was accepted';
  exception
    when others then
      if sqlerrm not ilike '%not allowed%' then raise; end if;
  end;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'FICTIONAL_FIXTURE',
    'prep.docx',
    'hash-ok',
    encode('fictional-bytes'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-01-03","status":"LOCKED","locked":true,"startTime":"1:00 PM"}}'::jsonb,
    '[{"code":"missing-people"}]'::jsonb,
    null,
    date '2032-01-03',
    array['Test Squad'],
    '1:00 PM'
  );
  if v_result ->> 'ok' is distinct from 'true' then
    raise exception 'intake failed: %', v_result;
  end if;
  if v_result ->> 'session_id' is distinct from '99999999-9999-4999-8999-9999999999b1' then
    raise exception 'intake matched the wrong session: %', v_result;
  end if;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'FICTIONAL_FIXTURE',
    'prep.docx',
    'hash-ok',
    encode('fictional-bytes'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-01-03","status":"LOCKED","locked":true}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-01-03',
    array['Test Squad'],
    '1:00 PM'
  );
  if v_result ->> 'reused' is distinct from 'true' then
    raise exception 'intake was not idempotent';
  end if;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'FICTIONAL_FIXTURE',
    'prep.docx',
    'hash-unlocked',
    encode('unlocked'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-01-03","status":"DRAFT","locked":false}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-01-03',
    array['Test Squad'],
    '1:00 PM'
  );
  if v_result ->> 'inbox' is distinct from 'true' or v_result ->> 'error' is distinct from 'Status must be LOCKED.' then
    raise exception 'unlocked prep was accepted: %', v_result;
  end if;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'FICTIONAL_FIXTURE',
    'prep.docx',
    'hash-unknown-squad',
    encode('unknown'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-01-03","status":"LOCKED","locked":true}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-01-03',
    array['No Such Squad'],
    '1:00 PM'
  );
  if v_result ->> 'inbox' is distinct from 'true' then
    raise exception 'unknown squad matched a session: %', v_result;
  end if;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'FICTIONAL_FIXTURE',
    'later.docx',
    'hash-later',
    encode('later-bytes'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-01-03","status":"LOCKED","locked":true}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-01-03',
    array['Test Squad'],
    '1:00 PM'
  );
  if v_result ->> 'ok' is distinct from 'true' then
    raise exception 'second file failed: %', v_result;
  end if;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'FICTIONAL_FIXTURE',
    'prep.docx',
    'hash-ok',
    encode('fictional-bytes'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-01-03","status":"LOCKED","locked":true}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-01-03',
    array['Test Squad'],
    '1:00 PM'
  );
  if v_result ->> 'activated' is distinct from 'true' then
    raise exception 'older file was not reactivated: %', v_result;
  end if;
end $$;

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999901', false);
set role authenticated;

insert into public.dm_notes (guild_id, session_id, body, created_by, dashboard_scene_key)
values (
  '11111111-1111-4111-8111-111111111111',
  '99999999-9999-4999-8999-9999999999b1',
  'dashboard secret note',
  '99999999-9999-4999-8999-999999999901',
  'scene-1'
);

insert into public.dm_notes (guild_id, session_id, body, created_by)
values (
  '11111111-1111-4111-8111-111111111111',
  '99999999-9999-4999-8999-9999999999b1',
  'ordinary staff note',
  '99999999-9999-4999-8999-999999999901'
);

do $$
declare
  v_n int;
begin
  select count(*) into v_n from public.dm_dashboard_versions;
  if v_n < 1 then
    raise exception 'DM saw % versions', v_n;
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999902', false);
set role authenticated;
do $$
declare
  v_n int;
begin
  select count(*) into v_n from public.dm_dashboard_versions;
  if v_n <> 0 then raise exception 'player saw versions'; end if;
  select count(*) into v_n from public.dm_dashboard_inbox;
  if v_n <> 0 then raise exception 'player saw inbox'; end if;
  select count(*) into v_n from public.dm_notes where dashboard_scene_key is not null;
  if v_n <> 0 then raise exception 'player saw dashboard notes'; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999904', false);
set role authenticated;
do $$
declare
  v_n int;
begin
  select count(*) into v_n from public.dm_dashboard_versions;
  if v_n <> 0 then raise exception 'curator saw versions'; end if;
  select count(*) into v_n from public.dm_notes where body = 'dashboard secret note';
  if v_n <> 0 then raise exception 'curator saw a dashboard note'; end if;
  select count(*) into v_n from public.dm_notes where body = 'ordinary staff note';
  if v_n <> 1 then raise exception 'curator lost an ordinary staff note'; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999905', false);
set role authenticated;
do $$
declare
  v_n int;
begin
  select count(*) into v_n from public.dm_dashboard_versions;
  if v_n <> 0 then raise exception 'other company DM saw versions'; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999901', false);
set role authenticated;
insert into public.dm_dashboard_facts (id, guild_id, session_id, player_text, kind, approved)
values (
  '99999999-9999-4999-8999-9999999999d1',
  '11111111-1111-4111-8111-111111111111',
  '99999999-9999-4999-8999-9999999999b1',
  'The missing wheel is in the gear loft.',
  'truth',
  true
);
select public.dm_dashboard_reveal_fact(
  '99999999-9999-4999-8999-9999999999d1',
  '99999999-9999-4999-8999-9999999999a1',
  '99999999-9999-4999-8999-9999999999c1'
);
reset role;

do $$
declare
  v_status text;
begin
  select e.editorial_status into v_status
  from public.dm_dashboard_facts f
  join public.story_entries e on e.id = f.story_entry_id
  where f.id = '99999999-9999-4999-8999-9999999999d1';
  if v_status is distinct from 'draft' then
    raise exception 'reveal marked the fact canon';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999902', false);
set role authenticated;
do $$
declare
  v_n int;
  v_book jsonb;
begin
  select count(*) into v_n
  from public.story_fact_public p
  where p.editorial_status = 'draft'
    and p.tier = 'discovery';
  if v_n <> 1 then
    raise exception 'recipient player could not read the revealed draft fact';
  end if;
  v_book := public.sirath_book('99999999-9999-4999-8999-9999999999c1');
  if v_book::text not like '%The missing wheel is in the gear loft.%' then
    raise exception 'recipient book missed the revealed fact: %', v_book;
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999906', false);
set role authenticated;
do $$
declare
  v_n int;
  v_book jsonb;
begin
  select count(*) into v_n
  from public.story_fact_public p
  where p.editorial_status = 'draft'
    and p.tier = 'discovery';
  if v_n <> 0 then
    raise exception 'other player read a fact revealed to someone else';
  end if;
  v_book := public.sirath_book('99999999-9999-4999-8999-9999999999c2');
  if v_book::text like '%The missing wheel is in the gear loft.%' then
    raise exception 'other player book showed a fact revealed to someone else';
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '', false);
set role anon;
do $$
begin
  perform 1 from public.dm_dashboard_versions;
  raise exception 'anon read versions';
exception
  when insufficient_privilege then null;
end $$;
reset role;

delete from public.dm_dashboard_knowledge where session_id = '99999999-9999-4999-8999-9999999999b1';
delete from public.story_reveals where source_session_id = '99999999-9999-4999-8999-9999999999b1';
delete from public.dm_dashboard_facts where session_id = '99999999-9999-4999-8999-9999999999b1';
delete from public.story_fact_text where body = 'The missing wheel is in the gear loft.';
delete from public.story_fact_public where entry_id in (select id from public.story_entries where display_name like 'The missing wheel%');
delete from public.story_entries where display_name like 'The missing wheel%';
delete from public.dm_dashboard_versions where session_id in (
  '99999999-9999-4999-8999-9999999999b1',
  '99999999-9999-4999-8999-9999999999b2',
  '99999999-9999-4999-8999-9999999999b3'
);
delete from public.dm_dashboard_live where session_id = '99999999-9999-4999-8999-9999999999b1';
delete from public.dm_dashboard_inbox where content_hash in ('hash-ok', 'hash-a', 'hash-unlocked', 'hash-unknown-squad', 'hash-later');
delete from public.dm_notes where session_id = '99999999-9999-4999-8999-9999999999b1';
delete from public.session_attendance where session_id = '99999999-9999-4999-8999-9999999999b1';
delete from public.characters where id in (
  '99999999-9999-4999-8999-9999999999c1',
  '99999999-9999-4999-8999-9999999999c2'
);
delete from public.sessions where id in (
  '99999999-9999-4999-8999-9999999999b1',
  '99999999-9999-4999-8999-9999999999b2',
  '99999999-9999-4999-8999-9999999999b3'
);
delete from public.squads where id in (
  '99999999-9999-4999-8999-9999999999a1',
  '99999999-9999-4999-8999-9999999999a2'
);
delete from public.guilds where id = '22222222-2222-4222-8222-222222222222';
update public.dm_prep_intake_runtime set write_secret_hash = null where id = 1;
delete from auth.users where id in (
  '99999999-9999-4999-8999-999999999901',
  '99999999-9999-4999-8999-999999999902',
  '99999999-9999-4999-8999-999999999903',
  '99999999-9999-4999-8999-999999999904',
  '99999999-9999-4999-8999-999999999905',
  '99999999-9999-4999-8999-999999999906'
);
