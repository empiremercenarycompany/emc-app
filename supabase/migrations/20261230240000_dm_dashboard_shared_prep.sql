-- Shared daily prep, squadless live tables, and squad name aliases.
-- Additive follow-up. Not applied to a hosted project by this change.

alter table public.dm_dashboard_live drop constraint if exists dm_dashboard_live_pkey;
alter table public.dm_dashboard_live alter column squad_id drop not null;
alter table public.dm_dashboard_live add column if not exists id uuid default gen_random_uuid();
update public.dm_dashboard_live set id = gen_random_uuid() where id is null;
alter table public.dm_dashboard_live alter column id set not null;
alter table public.dm_dashboard_live add primary key (id);
create unique index if not exists dm_dashboard_live_squad
  on public.dm_dashboard_live (session_id, squad_id)
  where squad_id is not null;
create unique index if not exists dm_dashboard_live_open
  on public.dm_dashboard_live (session_id)
  where squad_id is null;

create or replace function public.dm_squad_name_matches(p_squad_name text, p_query text)
returns boolean
language sql
immutable
as $$
  select lower(btrim(coalesce(p_squad_name, ''))) = lower(btrim(coalesce(p_query, '')))
    or (
      lower(btrim(p_squad_name)) in ('ccc', 'cold cut crew')
      and lower(btrim(p_query)) in ('ccc', 'cold cut crew', 'cold cut')
    )
    or (
      lower(btrim(p_squad_name)) in ('rbm', 'red bull monster')
      and lower(btrim(p_query)) in ('rbm', 'red bull monster', 'red bull')
    );
$$;

create or replace function public.dm_dashboard_reveal_fact(
  p_fact_id uuid,
  p_squad_id uuid,
  p_character_id uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fact public.dm_dashboard_facts;
  v_ids uuid[];
  v_id uuid;
  v_entry uuid;
  v_story_fact uuid;
  v_count int := 0;
begin
  if not ((public.is_dm() or public.is_admin())) then
    raise exception 'not allowed';
  end if;
  select * into v_fact from public.dm_dashboard_facts where id = p_fact_id;
  if not found then
    raise exception 'missing fact';
  end if;
  if not public.is_member(v_fact.guild_id) then
    raise exception 'not allowed';
  end if;
  if not v_fact.approved then
    raise exception 'approve the player-facing text first';
  end if;

  select coalesce(array_agg(a.character_id), '{}') into v_ids
  from public.session_attendance a
  join public.characters c on c.id = a.character_id
  where a.session_id = v_fact.session_id
    and (p_squad_id is null or c.squad_id is not distinct from p_squad_id)
    and c.archived_at is null;

  if coalesce(array_length(v_ids, 1), 0) = 0 then
    raise exception 'Nobody is marked present. Nothing was revealed.';
  end if;
  if p_character_id is not null then
    if not (p_character_id = any (v_ids)) then
      raise exception 'That character is not present at this table.';
    end if;
    v_ids := array[p_character_id];
  end if;

  if v_fact.story_entry_id is null then
    insert into public.story_entries (guild_id, kind, display_name, editorial_status, created_by)
    values (v_fact.guild_id, 'event', left(v_fact.player_text, 80), 'draft', auth.uid())
    returning id into v_entry;
    insert into public.story_fact_public (guild_id, entry_id, tier, editorial_status, dc_is_placeholder)
    values (v_fact.guild_id, v_entry, 'discovery', 'draft', true)
    returning id into v_story_fact;
    insert into public.story_fact_text (fact_id, body) values (v_story_fact, v_fact.player_text);
    update public.dm_dashboard_facts
      set story_entry_id = v_entry, story_fact_id = v_story_fact
      where id = v_fact.id;
  else
    v_entry := v_fact.story_entry_id;
    v_story_fact := v_fact.story_fact_id;
  end if;

  foreach v_id in array v_ids loop
    insert into public.story_reveals (guild_id, scope, scope_id, fact_id, source, source_session_id, revealed_by)
    select v_fact.guild_id, 'character', v_id, v_story_fact, 'dm', v_fact.session_id, auth.uid()
    where not exists (
      select 1 from public.story_reveals r
      where r.fact_id = v_story_fact and r.scope = 'character' and r.scope_id = v_id
    );
    insert into public.dm_dashboard_knowledge (guild_id, session_id, fact_id, character_id, wording, kind, scene_id)
    values (v_fact.guild_id, v_fact.session_id, v_fact.id, v_id, v_fact.player_text, v_fact.kind, v_fact.scene_id)
    on conflict (fact_id, character_id) do nothing;
    v_count := v_count + 1;
  end loop;

  return jsonb_build_object('ok', true, 'count', v_count);
end;
$$;

create or replace function public.dm_prep_store_session(
  p_guild uuid,
  p_session uuid,
  p_source_doc_id text,
  p_filename text,
  p_content_hash text,
  p_original bytea,
  p_parsed jsonb,
  p_warnings jsonb,
  p_squad_ids uuid[]
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.dm_dashboard_versions;
  v_live boolean := false;
  v_version int;
  v_id uuid;
  v_status text;
begin
  select * into v_existing
  from public.dm_dashboard_versions
  where session_id = p_session and content_hash = p_content_hash;
  if found then
    select exists (
      select 1 from public.dm_dashboard_live
      where session_id = p_session and clock_started_at is not null
    ) into v_live;
    if v_existing.status = 'active' then
      return jsonb_build_object('ok', true, 'reused', true, 'activated', false, 'session_id', p_session, 'version_id', v_existing.id, 'status', v_existing.status);
    end if;
    if v_live then
      return jsonb_build_object('ok', false, 'reused', true, 'activated', false, 'session_id', p_session, 'version_id', v_existing.id, 'status', v_existing.status, 'error', 'Play has started. The older file was not activated.');
    end if;
    update public.dm_dashboard_versions set status = 'superseded' where session_id = p_session and status = 'active' and id <> v_existing.id;
    update public.dm_dashboard_versions set status = 'active' where id = v_existing.id;
    return jsonb_build_object('ok', true, 'reused', true, 'activated', true, 'session_id', p_session, 'version_id', v_existing.id, 'status', 'active');
  end if;

  select exists (
    select 1 from public.dm_dashboard_live
    where session_id = p_session and clock_started_at is not null
  ) into v_live;
  select coalesce(max(version_number), 0) + 1 into v_version
  from public.dm_dashboard_versions
  where session_id = p_session;
  v_status := case when v_live then 'pending' else 'active' end;
  if v_status = 'active' then
    update public.dm_dashboard_versions set status = 'superseded' where session_id = p_session and status = 'active';
  end if;
  insert into public.dm_dashboard_versions (
    guild_id, session_id, version_number, status, source_doc_id, filename, content_hash, original, parsed, warnings, squad_ids
  ) values (
    p_guild, p_session, v_version, v_status, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash, p_original, coalesce(p_parsed, '{}'::jsonb), coalesce(p_warnings, '[]'::jsonb), coalesce(p_squad_ids, '{}')
  ) returning id into v_id;

  if coalesce(array_length(p_squad_ids, 1), 0) > 0 then
    insert into public.dm_dashboard_live (session_id, squad_id, guild_id)
    select p_session, squad_id, p_guild
    from unnest(p_squad_ids) as squad_id
    where not exists (
      select 1 from public.dm_dashboard_live live
      where live.session_id = p_session and live.squad_id = squad_id
    );
  else
    insert into public.dm_dashboard_live (session_id, squad_id, guild_id)
    select p_session, null, p_guild
    where not exists (
      select 1 from public.dm_dashboard_live live
      where live.session_id = p_session and live.squad_id is null
    );
  end if;

  return jsonb_build_object('ok', true, 'reused', false, 'activated', v_status = 'active', 'session_id', p_session, 'version_id', v_id, 'status', v_status);
end;
$$;

drop function if exists public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[], text);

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
  select coalesce(array_agg(s.id), '{}') into v_squad_ids
  from public.squads s
  where s.guild_id = v_guild
    and exists (
      select 1 from unnest(coalesce(p_squad_names, '{}')) as name
      where public.dm_squad_name_matches(s.name, name)
    );
  if v_named > 0 and coalesce(array_length(v_squad_ids, 1), 0) <> v_named then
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

create or replace function public.dm_dashboard_save_prep(
  p_session_id uuid,
  p_filename text,
  p_content_hash text,
  p_original_b64 text,
  p_parsed jsonb,
  p_warnings jsonb,
  p_squad_ids uuid[],
  p_source_doc_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guild uuid;
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'not allowed';
  end if;
  select guild_id into v_guild from public.sessions where id = p_session_id;
  if v_guild is null or not public.is_member(v_guild) then
    raise exception 'not allowed';
  end if;
  return public.dm_prep_store_session(
    v_guild, p_session_id, p_source_doc_id, p_filename, p_content_hash,
    decode(p_original_b64, 'base64'), p_parsed, p_warnings, p_squad_ids
  );
end;
$$;

revoke all on function public.dm_dashboard_save_prep(uuid, text, text, text, jsonb, jsonb, uuid[], text) from public, anon;
grant execute on function public.dm_dashboard_save_prep(uuid, text, text, text, jsonb, jsonb, uuid[], text) to authenticated;
revoke all on function public.dm_squad_name_matches(text, text) from public, anon, authenticated;
revoke all on function public.dm_prep_store_session(uuid, uuid, text, text, text, bytea, jsonb, jsonb, uuid[]) from public, anon, authenticated;
revoke all on function public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[], text, boolean) from public;
grant execute on function public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[], text, boolean) to anon, authenticated;
revoke all on function public.dm_dashboard_reveal_fact(uuid, uuid, uuid) from public, anon;
grant execute on function public.dm_dashboard_reveal_fact(uuid, uuid, uuid) to authenticated;
