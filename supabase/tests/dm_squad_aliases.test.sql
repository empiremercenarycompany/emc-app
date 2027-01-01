-- Squad alias matching for prep intake. Disposable database only. Fictional fixtures.
-- Uses the seeded company squads named RBM and CCC. Does not insert extra copies.

do $$
declare
  v_rbm uuid;
  v_ccc uuid;
begin
  select id into v_rbm
  from public.squads
  where guild_id = '11111111-1111-4111-8111-111111111111' and name = 'RBM'
  limit 1;
  select id into v_ccc
  from public.squads
  where guild_id = '11111111-1111-4111-8111-111111111111' and name = 'CCC'
  limit 1;
  if v_rbm is null or v_ccc is null then
    raise exception 'seeded RBM and CCC squads are required';
  end if;

  insert into public.sessions (id, guild_id, squad_id, title, session_date, scheduled_at) values
    ('96969696-9696-4969-8969-9696969696b1', '11111111-1111-4111-8111-111111111111', v_rbm, 'Fictional Copper Hall', date '2032-03-06', timestamptz '2032-03-06 20:00:00+00'),
    ('96969696-9696-4969-8969-9696969696b2', '11111111-1111-4111-8111-111111111111', v_ccc, 'Fictional Night Table', date '2032-03-06', timestamptz '2032-03-07 02:00:00+00');
end $$;

update public.dm_prep_intake_runtime
set write_secret_hash = encode(sha256(convert_to('prep-intake-secret', 'UTF8')), 'hex')
where id = 1;

do $$
declare
  v_alias text;
  v_result jsonb;
  v_rbm uuid;
  v_ccc uuid;
begin
  select id into v_rbm
  from public.squads
  where guild_id = '11111111-1111-4111-8111-111111111111' and name = 'RBM'
  limit 1;
  select id into v_ccc
  from public.squads
  where guild_id = '11111111-1111-4111-8111-111111111111' and name = 'CCC'
  limit 1;

  foreach v_alias in array array[
    'RBM',
    'rbm',
    'RBMS',
    'rbms',
    'R.B.M.S.',
    'Red Bull Monster Squad',
    'red bull monster squad',
    'Red-Bull Monster Squad',
    'Red Bull Monster',
    'RED BULL MONSTER'
  ]
  loop
    if not public.dm_squad_name_matches('RBM', v_alias) then
      raise exception 'RBM did not match alias %', v_alias;
    end if;
    if public.dm_resolve_squad_id('11111111-1111-4111-8111-111111111111', v_alias) is distinct from v_rbm then
      raise exception 'alias % did not resolve to the RBM squad', v_alias;
    end if;
  end loop;

  foreach v_alias in array array[
    'CCC',
    'ccc',
    'Cold Cut Crew',
    'cold cut crew',
    'Cold-Cut Crew',
    'Cold Cut',
    'COLD CUT'
  ]
  loop
    if not public.dm_squad_name_matches('CCC', v_alias) then
      raise exception 'CCC did not match alias %', v_alias;
    end if;
    if public.dm_resolve_squad_id('11111111-1111-4111-8111-111111111111', v_alias) is distinct from v_ccc then
      raise exception 'alias % did not resolve to the CCC squad', v_alias;
    end if;
  end loop;

  if public.dm_squad_name_matches('RBM', 'No Such Squad') then
    raise exception 'unknown squad name matched RBM';
  end if;
  if public.dm_squad_name_matches('CCC', 'Moonlit Badgers') then
    raise exception 'unknown squad name matched CCC';
  end if;
  if public.dm_resolve_squad_id('11111111-1111-4111-8111-111111111111', 'Moonlit Badgers') is not null then
    raise exception 'unknown squad name resolved to a squad';
  end if;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'FICTIONAL_ALIAS_DOC',
    'fictional-alias.docx',
    'hash-alias-rbms',
    encode('fictional-alias-bytes'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-03-06","status":"LOCKED","locked":true,"startTime":"1:00 PM"}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-03-06',
    array['Red Bull Monster Squad'],
    '1:00 PM'
  );
  if v_result ->> 'ok' is distinct from 'true' then
    raise exception 'locked prep with Red Bull Monster Squad failed: %', v_result;
  end if;
  if v_result ->> 'session_id' is distinct from '96969696-9696-4969-8969-9696969696b1' then
    raise exception 'alias intake matched the wrong session: %', v_result;
  end if;

  v_result := public.dm_prep_intake(
    'prep-intake-secret',
    'FICTIONAL_ALIAS_DOC',
    'fictional-alias.docx',
    'hash-alias-unknown',
    encode('fictional-unknown-bytes'::bytea, 'base64'),
    '{"header":{"sessionDate":"2032-03-06","status":"LOCKED","locked":true,"startTime":"1:00 PM"}}'::jsonb,
    '[]'::jsonb,
    null,
    date '2032-03-06',
    array['Moonlit Badgers'],
    '1:00 PM'
  );
  if v_result ->> 'inbox' is distinct from 'true'
    or v_result ->> 'error' is distinct from 'One or more squads in the prep could not be matched.' then
    raise exception 'unknown squad was accepted: %', v_result;
  end if;
end $$;

delete from public.dm_dashboard_live where session_id in (
  '96969696-9696-4969-8969-9696969696b1',
  '96969696-9696-4969-8969-9696969696b2'
);
delete from public.dm_dashboard_versions where session_id in (
  '96969696-9696-4969-8969-9696969696b1',
  '96969696-9696-4969-8969-9696969696b2'
);
delete from public.dm_dashboard_inbox where content_hash in ('hash-alias-rbms', 'hash-alias-unknown');
delete from public.sessions where id in (
  '96969696-9696-4969-8969-9696969696b1',
  '96969696-9696-4969-8969-9696969696b2'
);
update public.dm_prep_intake_runtime set write_secret_hash = null where id = 1;
