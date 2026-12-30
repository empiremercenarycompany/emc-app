-- Live DM dashboard. Disposable database only. Fictional names.

insert into auth.users (id, email) values
  ('99999999-9999-4999-8999-999999999901', 'dm-live@example.test'),
  ('99999999-9999-4999-8999-999999999902', 'player-live@example.test'),
  ('99999999-9999-4999-8999-999999999903', 'admin-live@example.test'),
  ('99999999-9999-4999-8999-999999999904', 'curator-live@example.test'),
  ('99999999-9999-4999-8999-999999999905', 'dm-other@example.test');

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
  ('99999999-9999-4999-8999-9999999999a1', '11111111-1111-4111-8111-111111111111', 'Test Squad');

insert into public.sessions (id, guild_id, squad_id, title, session_date) values
  ('99999999-9999-4999-8999-9999999999b1', '11111111-1111-4111-8111-111111111111', '99999999-9999-4999-8999-9999999999a1', 'Copper Workshop', date '2032-01-03');

update public.dm_prep_intake_runtime set write_secret = 'prep-intake-secret' where id = 1;

do $$
declare
  v_result jsonb;
begin
  begin
    perform public.dm_prep_intake('short', 'FICTIONAL_FIXTURE', 'prep.docx', 'hash-a', encode('docx'::bytea, 'base64'), '{}'::jsonb, '[]'::jsonb, 'bad file', date '2032-01-03', array['Test Squad']);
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
    '{"header":{"sessionDate":"2032-01-03"}}'::jsonb,
    '[{"code":"missing-people"}]'::jsonb,
    null,
    date '2032-01-03',
    array['Test Squad']
  );
  if v_result ->> 'ok' is distinct from 'true' then
    raise exception 'intake failed: %', v_result;
  end if;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'FICTIONAL_FIXTURE',
    'prep.docx',
    'hash-ok',
    encode('fictional-bytes'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-01-03"}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-01-03',
    array['Test Squad']
  );
  if v_result ->> 'reused' is distinct from 'true' then
    raise exception 'intake was not idempotent';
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
  if v_n <> 1 then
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

delete from public.dm_dashboard_versions where session_id = '99999999-9999-4999-8999-9999999999b1';
delete from public.dm_dashboard_live where session_id = '99999999-9999-4999-8999-9999999999b1';
delete from public.dm_dashboard_inbox where content_hash in ('hash-ok', 'hash-a');
delete from public.dm_notes where session_id = '99999999-9999-4999-8999-9999999999b1';
delete from public.sessions where id = '99999999-9999-4999-8999-9999999999b1';
delete from public.squads where id = '99999999-9999-4999-8999-9999999999a1';
delete from public.guilds where id = '22222222-2222-4222-8222-222222222222';
update public.dm_prep_intake_runtime set write_secret = null where id = 1;
delete from auth.users where id in (
  '99999999-9999-4999-8999-999999999901',
  '99999999-9999-4999-8999-999999999902',
  '99999999-9999-4999-8999-999999999903',
  '99999999-9999-4999-8999-999999999904',
  '99999999-9999-4999-8999-999999999905'
);
