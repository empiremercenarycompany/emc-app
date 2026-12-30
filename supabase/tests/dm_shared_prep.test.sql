-- Shared daily prep and squad aliases. Disposable database only. Fictional names.

insert into public.squads (id, guild_id, name) values
  ('97979797-9797-4979-8979-9797979797a1', '11111111-1111-4111-8111-111111111111', 'CCC');

insert into public.sessions (id, guild_id, squad_id, title, session_date, scheduled_at) values
  ('97979797-9797-4979-8979-9797979797b1', '11111111-1111-4111-8111-111111111111', '97979797-9797-4979-8979-9797979797a1', 'Morning table', date '2032-02-02', timestamptz '2032-02-02 20:00:00+00'),
  ('97979797-9797-4979-8979-9797979797b2', '11111111-1111-4111-8111-111111111111', null, 'Open table', date '2032-02-02', timestamptz '2032-02-03 02:00:00+00');

update public.dm_prep_intake_runtime
set write_secret_hash = encode(sha256(convert_to('prep-intake-secret', 'UTF8')), 'hex')
where id = 1;

do $$
declare
  v_result jsonb;
  v_n int;
begin
  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'SHARED_DOC',
    'shared.docx',
    'hash-shared',
    encode('shared-bytes'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-02-02","status":"LOCKED","locked":true,"sessionsAll":true}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-02-02',
    array[]::text[],
    null,
    true
  );
  if v_result ->> 'ok' is distinct from 'true' then
    raise exception 'shared intake failed: %', v_result;
  end if;
  select count(*) into v_n from public.dm_dashboard_versions
  where content_hash = 'hash-shared' and status = 'active';
  if v_n <> 2 then
    raise exception 'shared prep attached to % sessions', v_n;
  end if;
  select count(*) into v_n from public.dm_dashboard_live
  where session_id = '97979797-9797-4979-8979-9797979797b2' and squad_id is null;
  if v_n <> 1 then
    raise exception 'squadless session has no live row';
  end if;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'SHARED_DOC',
    'shared-2.docx',
    'hash-shared-2',
    encode('shared-bytes-2'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-02-02","status":"LOCKED","locked":true,"sessionsAll":true}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-02-02',
    array[]::text[],
    null,
    true
  );
  select count(*) into v_n from public.dm_dashboard_versions
  where session_id in ('97979797-9797-4979-8979-9797979797b1', '97979797-9797-4979-8979-9797979797b2')
    and content_hash = 'hash-shared-2' and status = 'active';
  if v_n <> 2 then
    raise exception 're-intake did not update every session';
  end if;

  if not public.dm_squad_name_matches('CCC', 'Cold Cut Crew') then
    raise exception 'full squad name did not match';
  end if;
  if not public.dm_squad_name_matches('CCC', 'ccc') then
    raise exception 'abbreviation match was case-sensitive';
  end if;
end $$;

delete from public.dm_dashboard_live where session_id in (
  '97979797-9797-4979-8979-9797979797b1',
  '97979797-9797-4979-8979-9797979797b2'
);
delete from public.dm_dashboard_versions where session_id in (
  '97979797-9797-4979-8979-9797979797b1',
  '97979797-9797-4979-8979-9797979797b2'
);
delete from public.sessions where id in (
  '97979797-9797-4979-8979-9797979797b1',
  '97979797-9797-4979-8979-9797979797b2'
);
delete from public.squads where id = '97979797-9797-4979-8979-9797979797a1';
update public.dm_prep_intake_runtime set write_secret_hash = null where id = 1;
