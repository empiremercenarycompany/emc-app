-- Secret-gated sound preload and trailing Squad matching.
-- Additive. Not applied to a hosted project by this change.

alter table public.dm_sound_assets
  add column if not exists attribution text;

create or replace function public.dm_squad_name_matches(p_squad_name text, p_query text)
returns boolean
language sql
immutable
as $$
  with names as (
    select
      lower(btrim(coalesce(p_squad_name, ''))) as squad_name,
      lower(btrim(coalesce(p_query, ''))) as query_name
  )
  select squad_name = query_name
    or (squad_name in ('ccc', 'cold cut crew') and query_name in ('ccc', 'cold cut crew', 'cold cut'))
    or (squad_name in ('rbm', 'red bull monster') and query_name in ('rbm', 'red bull monster', 'red bull'))
    or regexp_replace(squad_name, '\s+squad$', '') = regexp_replace(query_name, '\s+squad$', '')
  from names;
$$;

create or replace function public.dm_sound_preload(
  p_secret text,
  p_key text,
  p_title text,
  p_author text,
  p_source text,
  p_license text,
  p_license_url text,
  p_attribution text,
  p_mime text,
  p_bytes_b64 text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guild uuid;
  v_bytes bytea;
  v_id uuid;
begin
  if not public.dm_prep_secret_ok(p_secret) then
    raise exception 'not allowed';
  end if;
  v_guild := public.dm_company_guild();
  if v_guild is null then
    raise exception 'company missing';
  end if;
  if p_key is null or btrim(p_key) = '' or p_title is null or btrim(p_title) = '' then
    raise exception 'missing sound';
  end if;
  v_bytes := decode(p_bytes_b64, 'base64');
  if v_bytes is null or octet_length(v_bytes) < 1 or octet_length(v_bytes) > 4194304 then
    raise exception 'sound size';
  end if;
  insert into public.dm_sound_assets (
    guild_id, title, author, source_url, license, license_url, attribution, mime, byte_size, bytes, starter_key
  ) values (
    v_guild, btrim(p_title), nullif(btrim(coalesce(p_author, '')), ''), nullif(btrim(coalesce(p_source, '')), ''),
    coalesce(nullif(btrim(p_license), ''), 'preload'), nullif(btrim(coalesce(p_license_url, '')), ''),
    nullif(btrim(coalesce(p_attribution, '')), ''), coalesce(nullif(btrim(p_mime), ''), 'application/octet-stream'),
    octet_length(v_bytes), v_bytes, btrim(p_key)
  )
  on conflict (guild_id, starter_key) do update set
    title = excluded.title,
    author = excluded.author,
    source_url = excluded.source_url,
    license = excluded.license,
    license_url = excluded.license_url,
    attribution = excluded.attribution,
    mime = excluded.mime,
    byte_size = excluded.byte_size,
    bytes = excluded.bytes
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'key', btrim(p_key));
end;
$$;


create or replace function public.dm_resolve_squad_id(p_guild uuid, p_query text)
returns uuid
language plpgsql
stable
as $$
declare
  v_ids uuid[];
begin
  select coalesce(array_agg(s.id), '{}') into v_ids
  from public.squads s
  where s.guild_id = p_guild
    and (
      lower(btrim(s.name)) = lower(btrim(p_query))
      or public.dm_squad_name_matches(s.name, p_query)
    )
    and (
      lower(btrim(s.name)) = lower(btrim(p_query))
      or not exists (
        select 1 from public.squads exact
        where exact.guild_id = p_guild
          and lower(btrim(exact.name)) = lower(btrim(p_query))
      )
    );
  if coalesce(array_length(v_ids, 1), 0) = 1 then
    return v_ids[1];
  end if;
  return null;
end;
$$;

revoke all on function public.dm_resolve_squad_id(uuid, text) from public, anon, authenticated;
revoke all on function public.dm_squad_name_matches(text, text) from public, anon, authenticated;
revoke all on function public.dm_sound_preload(text, text, text, text, text, text, text, text, text, text) from public;
grant execute on function public.dm_sound_preload(text, text, text, text, text, text, text, text, text, text) to anon, authenticated;

create or replace function public.dm_prep_intake(
  p_secret text,
  p_source_doc_id text,
  p_filename text,
  p_content_hash text,
  p_original_b64 text,
  p_parsed jsonb,
  p_warnings jsonb,
  p_parse_error text,
  p_session_date date,
  p_squad_names text[],
  p_start_time text,
  p_sessions_all boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guild uuid;
  v_session uuid;
  v_sessions uuid[];
  v_count int;
  v_squad_ids uuid[] := '{}';
  v_named int;
  v_original bytea;
  v_start int;
  v_locked boolean;
  v_all boolean;
  v_one jsonb;
  v_results jsonb := '[]'::jsonb;
  v_ok boolean := true;
begin
  if not public.dm_prep_secret_ok(p_secret) then
    raise exception 'not allowed';
  end if;
  v_guild := public.dm_company_guild();
  if v_guild is null then
    raise exception 'company missing';
  end if;
  v_original := decode(p_original_b64, 'base64');
  v_locked := lower(btrim(coalesce(p_parsed #>> '{header,status}', ''))) = 'locked'
    or coalesce((p_parsed #>> '{header,locked}')::boolean, false);
  v_all := coalesce(p_sessions_all, false) or lower(btrim(coalesce(p_parsed #>> '{header,sessionsAll}', ''))) = 'true';
  v_start := public.dm_prep_start_minutes(p_start_time);

  if p_parse_error is not null or p_session_date is null or (not v_all and v_start is null) or not v_locked then
    insert into public.dm_dashboard_inbox (guild_id, source_doc_id, filename, content_hash, original, parsed, warnings, error)
    values (
      v_guild, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash, v_original, p_parsed, coalesce(p_warnings, '[]'::jsonb),
      coalesce(p_parse_error, case when not v_locked then 'Status must be LOCKED.' when not v_all and v_start is null then 'The prep has no start time to match.' else 'The session could not be matched.' end)
    );
    return jsonb_build_object(
      'ok', false,
      'inbox', true,
      'error', coalesce(p_parse_error, case when not v_locked then 'Status must be LOCKED.' when not v_all and v_start is null then 'The prep has no start time to match.' else 'The session could not be matched.' end),
      'warnings', coalesce(p_warnings, '[]'::jsonb)
    );
  end if;

  if v_all then
    select coalesce(array_agg(s.id order by s.scheduled_at, s.id), '{}') into v_sessions
    from public.sessions s
    where s.guild_id = v_guild and s.session_date = p_session_date;
    if coalesce(array_length(v_sessions, 1), 0) = 0 then
      insert into public.dm_dashboard_inbox (guild_id, source_doc_id, filename, content_hash, original, parsed, warnings, error)
      values (v_guild, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash, v_original, p_parsed, coalesce(p_warnings, '[]'::jsonb), 'No session matches that date.');
      return jsonb_build_object('ok', false, 'inbox', true, 'error', 'No session matches that date.', 'warnings', coalesce(p_warnings, '[]'::jsonb));
    end if;
    foreach v_session in array v_sessions loop
      v_one := public.dm_prep_store_session(v_guild, v_session, p_source_doc_id, p_filename, p_content_hash, v_original, p_parsed, p_warnings, '{}');
      v_results := v_results || jsonb_build_array(v_one);
      if coalesce((v_one ->> 'ok')::boolean, false) is not true then
        v_ok := false;
      end if;
    end loop;
    return jsonb_build_object(
      'ok', v_ok,
      'session_id', v_sessions[1],
      'session_ids', to_jsonb(v_sessions),
      'results', v_results,
      'warnings', coalesce(p_warnings, '[]'::jsonb),
      'error', case when v_ok then null else 'One or more sessions did not take the shared prep.' end
    );
  end if;

  v_named := coalesce(array_length(p_squad_names, 1), 0);
  select coalesce(array_agg(public.dm_resolve_squad_id(v_guild, name)), '{}') into v_squad_ids
  from unnest(coalesce(p_squad_names, '{}')) as name;
  if v_named > 0 and (
    select count(*) from unnest(v_squad_ids) as squad_id where squad_id is not null
  ) <> v_named then
    insert into public.dm_dashboard_inbox (guild_id, source_doc_id, filename, content_hash, original, parsed, warnings, error)
    values (v_guild, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash, v_original, p_parsed, coalesce(p_warnings, '[]'::jsonb), 'One or more squads in the prep could not be matched.');
    return jsonb_build_object('ok', false, 'inbox', true, 'error', 'One or more squads in the prep could not be matched.', 'warnings', coalesce(p_warnings, '[]'::jsonb));
  end if;

  select count(*) into v_count
  from public.sessions s
  where s.guild_id = v_guild
    and s.session_date = p_session_date
    and s.scheduled_at is not null
    and (
      extract(hour from (s.scheduled_at at time zone 'America/Denver'))::int * 60
      + extract(minute from (s.scheduled_at at time zone 'America/Denver'))::int
    ) = v_start
    and (
      v_named = 0
      or s.squad_id = any (v_squad_ids)
    );

  if v_count <> 1 then
    insert into public.dm_dashboard_inbox (guild_id, source_doc_id, filename, content_hash, original, parsed, warnings, error)
    values (
      v_guild, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash, v_original, p_parsed, coalesce(p_warnings, '[]'::jsonb),
      case when v_count = 0 then 'No session matches that date and start time.' else 'More than one session matches that date and start time.' end
    );
    return jsonb_build_object(
      'ok', false,
      'inbox', true,
      'error', case when v_count = 0 then 'No session matches that date and start time.' else 'More than one session matches that date and start time.' end,
      'warnings', coalesce(p_warnings, '[]'::jsonb)
    );
  end if;

  select s.id into v_session
  from public.sessions s
  where s.guild_id = v_guild
    and s.session_date = p_session_date
    and s.scheduled_at is not null
    and (
      extract(hour from (s.scheduled_at at time zone 'America/Denver'))::int * 60
      + extract(minute from (s.scheduled_at at time zone 'America/Denver'))::int
    ) = v_start
    and (
      v_named = 0
      or s.squad_id = any (v_squad_ids)
    )
  limit 1;

  v_one := public.dm_prep_store_session(v_guild, v_session, p_source_doc_id, p_filename, p_content_hash, v_original, p_parsed, p_warnings, v_squad_ids);
  return v_one || jsonb_build_object('warnings', coalesce(p_warnings, '[]'::jsonb));
end;
$$;


revoke all on function public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[], text, boolean) from public;
grant execute on function public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[], text, boolean) to anon, authenticated;
