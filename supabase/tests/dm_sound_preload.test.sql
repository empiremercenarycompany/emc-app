-- Secret-gated sound preload. Disposable database only. Fictional names.

update public.dm_prep_intake_runtime
set write_secret_hash = encode(sha256(convert_to('prep-intake-secret', 'UTF8')), 'hex')
where id = 1;

do $$
declare
  v_first jsonb;
  v_second jsonb;
  v_mime text;
  v_n int;
begin
  begin
    perform public.dm_sound_preload('wrong-secret-value', 'fixture-tone', 'Fixture tone', 'EMC fixture', 'local fixture', 'CC0-1.0', null, 'EMC fixture, CC0', 'audio/mpeg', encode('abc'::bytea, 'base64'));
    raise exception 'wrong secret stored a sound';
  exception
    when others then
      if sqlerrm not ilike '%not allowed%' then raise; end if;
  end;

  v_first := public.dm_sound_preload('prep-intake-secret', 'fixture-tone', 'Fixture tone', 'EMC fixture', 'local fixture', 'CC0-1.0', null, 'EMC fixture, CC0', 'audio/mpeg', encode('abc'::bytea, 'base64'));
  v_second := public.dm_sound_preload('prep-intake-secret', 'fixture-tone', 'Fixture tone updated', 'EMC fixture', 'local fixture', 'CC0-1.0', null, 'EMC fixture, CC0', 'audio/mpeg', encode('abcd'::bytea, 'base64'));
  if v_first ->> 'id' is distinct from v_second ->> 'id' then
    raise exception 'preload was not idempotent';
  end if;
  select mime into v_mime from public.dm_sound_assets where starter_key = 'fixture-tone';
  if v_mime is distinct from 'audio/mpeg' then
    raise exception 'preload stored mime %', v_mime;
  end if;
  select count(*) into v_n from public.dm_sound_assets where starter_key = 'fixture-tone';
  if v_n <> 1 then
    raise exception 'preload stored % rows', v_n;
  end if;
  if not public.dm_squad_name_matches('Red Bull Monster', 'Red Bull Monster Squad') then
    raise exception 'trailing Squad was not ignored';
  end if;
end $$;

delete from public.dm_sound_assets where starter_key = 'fixture-tone';
update public.dm_prep_intake_runtime set write_secret_hash = null where id = 1;
