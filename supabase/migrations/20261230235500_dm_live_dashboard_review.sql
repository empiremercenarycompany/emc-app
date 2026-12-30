-- Follow-up to the live DM dashboard. Additive. Not applied to a hosted project by this change.
-- After apply, store the SHA-256 hash of the intake secret. Do not commit the secret:
--   update public.dm_prep_intake_runtime
--   set write_secret_hash = encode(sha256(convert_to('<EMC_DM_PREP_INTAKE_SECRET>', 'UTF8')), 'hex')
--   where id = 1;

alter table public.dm_prep_intake_runtime
  add column if not exists write_secret_hash text;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'dm_prep_intake_runtime' and column_name = 'write_secret'
  ) then
    update public.dm_prep_intake_runtime
    set write_secret_hash = encode(sha256(convert_to(btrim(write_secret), 'UTF8')), 'hex')
    where write_secret is not null and btrim(write_secret) <> '' and write_secret_hash is null;
    alter table public.dm_prep_intake_runtime drop column write_secret;
  end if;
end $$;

comment on table public.dm_prep_intake_runtime is
  'SHA-256 hash of the prep intake secret. No API role can read this table.';

create or replace function public.dm_prep_secret_ok(p_secret text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_expected text;
  v_given text;
begin
  select write_secret_hash into v_expected from public.dm_prep_intake_runtime where id = 1;
  if v_expected is null or char_length(v_expected) <> 64 then
    return false;
  end if;
  v_given := encode(sha256(convert_to(btrim(coalesce(p_secret, '')), 'UTF8')), 'hex');
  return v_given = v_expected and char_length(btrim(coalesce(p_secret, ''))) >= 16;
end;
$$;

create or replace function public.dm_prep_start_minutes(p_start text)
returns int
language plpgsql
immutable
as $$
declare
  v_match text[];
  v_hour int;
  v_minute int;
  v_ap text;
begin
  v_match := regexp_match(coalesce(p_start, ''), '(\d{1,2}):(\d{2})\s*(AM|PM)?', 'i');
  if v_match is null then
    return null;
  end if;
  v_hour := v_match[1]::int;
  v_minute := v_match[2]::int;
  v_ap := upper(coalesce(v_match[3], ''));
  if v_ap = 'PM' and v_hour < 12 then
    v_hour := v_hour + 12;
  end if;
  if v_ap = 'AM' and v_hour = 12 then
    v_hour := 0;
  end if;
  return v_hour * 60 + v_minute;
end;
$$;

create or replace function public.dm_dashboard_activate_version(p_session_id uuid, p_version_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guild uuid;
  v_row public.dm_dashboard_versions;
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'not allowed';
  end if;
  select guild_id into v_guild from public.sessions where id = p_session_id;
  if v_guild is null or not public.is_member(v_guild) then
    raise exception 'not allowed';
  end if;
  select * into v_row from public.dm_dashboard_versions where id = p_version_id and session_id = p_session_id;
  if not found then
    raise exception 'missing version';
  end if;
  update public.dm_dashboard_versions
    set status = 'superseded'
    where session_id = p_session_id and status = 'active' and id <> p_version_id;
  update public.dm_dashboard_versions
    set status = 'active'
    where id = p_version_id;
  return jsonb_build_object('ok', true, 'version_id', p_version_id, 'status', 'active');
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
  v_existing public.dm_dashboard_versions;
  v_live boolean := false;
  v_version int;
  v_id uuid;
  v_status text;
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'not allowed';
  end if;
  select guild_id into v_guild from public.sessions where id = p_session_id;
  if v_guild is null or not public.is_member(v_guild) then
    raise exception 'not allowed';
  end if;

  select * into v_existing
  from public.dm_dashboard_versions
  where session_id = p_session_id and content_hash = p_content_hash;
  if found then
    select exists (
      select 1 from public.dm_dashboard_live
      where session_id = p_session_id and clock_started_at is not null
    ) into v_live;
    if v_existing.status = 'active' then
      return jsonb_build_object('ok', true, 'reused', true, 'activated', false, 'version_id', v_existing.id, 'status', 'active');
    end if;
    if v_live then
      return jsonb_build_object('ok', false, 'reused', true, 'activated', false, 'version_id', v_existing.id, 'status', v_existing.status, 'error', 'Play has started. The older file was not activated.');
    end if;
    perform public.dm_dashboard_activate_version(p_session_id, v_existing.id);
    return jsonb_build_object('ok', true, 'reused', true, 'activated', true, 'version_id', v_existing.id, 'status', 'active');
  end if;

  select exists (
    select 1 from public.dm_dashboard_live
    where session_id = p_session_id and clock_started_at is not null
  ) into v_live;
  select coalesce(max(version_number), 0) + 1 into v_version
  from public.dm_dashboard_versions
  where session_id = p_session_id;
  v_status := case when v_live then 'pending' else 'active' end;
  if v_status = 'active' then
    update public.dm_dashboard_versions set status = 'superseded' where session_id = p_session_id and status = 'active';
  end if;
  insert into public.dm_dashboard_versions (
    guild_id, session_id, version_number, status, source_doc_id, filename, content_hash, original, parsed, warnings, squad_ids, imported_by
  ) values (
    v_guild, p_session_id, v_version, v_status, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash,
    decode(p_original_b64, 'base64'), coalesce(p_parsed, '{}'::jsonb), coalesce(p_warnings, '[]'::jsonb), coalesce(p_squad_ids, '{}'), auth.uid()
  ) returning id into v_id;
  insert into public.dm_dashboard_live (session_id, squad_id, guild_id)
  select p_session_id, squad_id, v_guild
  from unnest(coalesce(p_squad_ids, '{}')) as squad_id
  on conflict (session_id, squad_id) do nothing;
  return jsonb_build_object('ok', true, 'reused', false, 'activated', v_status = 'active', 'version_id', v_id, 'status', v_status);
end;
$$;

drop function if exists public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[]);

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
  p_start_time text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_guild uuid;
  v_session uuid;
  v_count int;
  v_squad_ids uuid[] := '{}';
  v_named int;
  v_existing public.dm_dashboard_versions;
  v_live boolean := false;
  v_version int;
  v_id uuid;
  v_status text;
  v_original bytea;
  v_start int;
  v_locked boolean;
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
  v_start := public.dm_prep_start_minutes(p_start_time);

  if p_parse_error is not null or p_session_date is null or v_start is null or not v_locked then
    insert into public.dm_dashboard_inbox (guild_id, source_doc_id, filename, content_hash, original, parsed, warnings, error)
    values (
      v_guild, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash, v_original, p_parsed, coalesce(p_warnings, '[]'::jsonb),
      coalesce(p_parse_error, case when not v_locked then 'Status must be LOCKED.' when v_start is null then 'The prep has no start time to match.' else 'The session could not be matched.' end)
    );
    return jsonb_build_object(
      'ok', false,
      'inbox', true,
      'error', coalesce(p_parse_error, case when not v_locked then 'Status must be LOCKED.' when v_start is null then 'The prep has no start time to match.' else 'The session could not be matched.' end),
      'warnings', coalesce(p_warnings, '[]'::jsonb)
    );
  end if;

  v_named := coalesce(array_length(p_squad_names, 1), 0);
  select coalesce(array_agg(s.id), '{}') into v_squad_ids
  from public.squads s
  where s.guild_id = v_guild
    and exists (
      select 1 from unnest(coalesce(p_squad_names, '{}')) as name
      where lower(btrim(s.name)) = lower(btrim(name))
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

  select * into v_existing
  from public.dm_dashboard_versions
  where session_id = v_session and content_hash = p_content_hash;
  if found then
    select exists (
      select 1 from public.dm_dashboard_live
      where session_id = v_session and clock_started_at is not null
    ) into v_live;
    if v_existing.status = 'active' then
      return jsonb_build_object('ok', true, 'reused', true, 'activated', false, 'session_id', v_session, 'version_id', v_existing.id, 'status', v_existing.status, 'warnings', coalesce(p_warnings, '[]'::jsonb));
    end if;
    if v_live then
      return jsonb_build_object('ok', false, 'reused', true, 'activated', false, 'session_id', v_session, 'version_id', v_existing.id, 'status', v_existing.status, 'error', 'Play has started. The older file was not activated.', 'warnings', coalesce(p_warnings, '[]'::jsonb));
    end if;
    update public.dm_dashboard_versions set status = 'superseded' where session_id = v_session and status = 'active' and id <> v_existing.id;
    update public.dm_dashboard_versions set status = 'active' where id = v_existing.id;
    return jsonb_build_object('ok', true, 'reused', true, 'activated', true, 'session_id', v_session, 'version_id', v_existing.id, 'status', 'active', 'warnings', coalesce(p_warnings, '[]'::jsonb));
  end if;

  select exists (
    select 1 from public.dm_dashboard_live
    where session_id = v_session and clock_started_at is not null
  ) into v_live;

  select coalesce(max(version_number), 0) + 1 into v_version
  from public.dm_dashboard_versions
  where session_id = v_session;

  v_status := case when v_live then 'pending' else 'active' end;
  if v_status = 'active' then
    update public.dm_dashboard_versions set status = 'superseded' where session_id = v_session and status = 'active';
  end if;

  insert into public.dm_dashboard_versions (
    guild_id, session_id, version_number, status, source_doc_id, filename, content_hash, original, parsed, warnings, squad_ids
  ) values (
    v_guild, v_session, v_version, v_status, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash, v_original, coalesce(p_parsed, '{}'::jsonb), coalesce(p_warnings, '[]'::jsonb), v_squad_ids
  ) returning id into v_id;

  if coalesce(array_length(v_squad_ids, 1), 0) > 0 then
    insert into public.dm_dashboard_live (session_id, squad_id, guild_id, current_scene_id)
    select v_session, squad_id, v_guild, null
    from unnest(v_squad_ids) as squad_id
    on conflict (session_id, squad_id) do nothing;
  end if;

  return jsonb_build_object(
    'ok', true,
    'reused', false,
    'activated', v_status = 'active',
    'session_id', v_session,
    'version_id', v_id,
    'status', v_status,
    'warnings', coalesce(p_warnings, '[]'::jsonb)
  );
end;
$$;

create or replace function sirath_internal.character_knows_fact(p_character uuid, p_fact uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  f public.story_fact_public;
  squad uuid;
  passive int;
  extra int;
  roll int;
begin
  select * into f from public.story_fact_public where id = p_fact;
  if not found then
    return false;
  end if;
  select squad_id into squad from public.characters where id = p_character;
  if f.editorial_status = 'draft' then
    return exists (
      select 1 from public.story_reveals r
      where r.fact_id = f.id
        and ((r.scope = 'character' and r.scope_id = p_character) or (r.scope = 'squad' and r.scope_id is not distinct from squad))
    );
  end if;
  if f.editorial_status <> 'canon' then
    return false;
  end if;
  if f.tier = 'common' then
    return exists (
      select 1 from public.story_reveals r
      where r.entry_id = f.entry_id
        and ((r.scope = 'character' and r.scope_id = p_character) or (r.scope = 'squad' and r.scope_id is not distinct from squad))
    );
  end if;
  if f.tier = 'discovery' then
    return exists (
      select 1 from public.story_reveals r
      where r.fact_id = f.id
        and ((r.scope = 'character' and r.scope_id = p_character) or (r.scope = 'squad' and r.scope_id is not distinct from squad))
    );
  end if;
  extra := sirath_internal.culture_extra(p_character, f.skill, f.culture_key);
  passive := 10 + sirath_internal.skill_modifier(p_character, f.skill) + extra;
  roll := sirath_internal.best_roll(p_character, f.entry_id, f.skill);
  if f.tier = 'baseline' and passive >= coalesce(f.dc, 99) then
    return true;
  end if;
  if roll is not null and roll + extra >= coalesce(f.dc, 99) then
    return true;
  end if;
  return false;
end;
$$;

create or replace function sirath_internal.entry_visible_to(p_entry uuid, p_character uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.story_reveals r
    join public.characters c on c.id = p_character
    join public.story_entries e on e.id = p_entry
    left join public.story_fact_public f on f.id = r.fact_id
    where e.editorial_status in ('canon', 'draft')
      and (r.entry_id = p_entry or f.entry_id = p_entry)
      and (
        (r.scope = 'character' and r.scope_id = c.id)
        or (r.scope = 'squad' and r.scope_id is not distinct from c.squad_id)
      )
  );
$$;

drop policy if exists story_entries_read on public.story_entries;
create policy story_entries_read on public.story_entries
  for select to authenticated using (
    editorial_status in ('canon', 'draft')
    and (
      public.is_dm() or public.is_staff()
      or exists (
        select 1
        from public.characters c
        join public.story_reveals r on (
          r.entry_id = story_entries.id
          or r.fact_id in (select p.id from public.story_fact_public p where p.entry_id = story_entries.id)
        )
        where c.user_id = auth.uid()
          and (
            (r.scope = 'character' and r.scope_id = c.id)
            or (r.scope = 'squad' and r.scope_id is not distinct from c.squad_id)
          )
      )
    )
  );

drop policy if exists story_fact_public_read on public.story_fact_public;
create policy story_fact_public_read on public.story_fact_public
  for select to authenticated using (
    (
      editorial_status = 'canon'
      and (
        public.is_dm() or public.is_staff()
        or (
          exists (
            select 1
            from public.characters c
            join public.story_reveals r on r.entry_id = story_fact_public.entry_id
            where c.user_id = auth.uid()
              and (
                (r.scope = 'character' and r.scope_id = c.id)
                or (r.scope = 'squad' and r.scope_id is not distinct from c.squad_id)
              )
          )
          and (
            tier <> 'discovery'
            or exists (
              select 1
              from public.characters c
              join public.story_reveals r on r.fact_id = story_fact_public.id
              where c.user_id = auth.uid()
                and (
                  (r.scope = 'character' and r.scope_id = c.id)
                  or (r.scope = 'squad' and r.scope_id is not distinct from c.squad_id)
                )
            )
          )
        )
      )
    )
    or (
      editorial_status = 'draft'
      and (
        public.is_dm() or public.is_staff()
        or exists (
          select 1
          from public.characters c
          join public.story_reveals r on r.fact_id = story_fact_public.id
          where c.user_id = auth.uid()
            and (
              (r.scope = 'character' and r.scope_id = c.id)
              or (r.scope = 'squad' and r.scope_id is not distinct from c.squad_id)
            )
        )
      )
    )
  );

revoke all on function public.dm_prep_secret_ok(text) from public, anon, authenticated;
revoke all on function public.dm_prep_start_minutes(text) from public, anon, authenticated;
revoke all on function public.dm_dashboard_activate_version(uuid, uuid) from public, anon;
grant execute on function public.dm_dashboard_activate_version(uuid, uuid) to authenticated;
revoke all on function public.dm_dashboard_save_prep(uuid, text, text, text, jsonb, jsonb, uuid[], text) from public, anon;
grant execute on function public.dm_dashboard_save_prep(uuid, text, text, text, jsonb, jsonb, uuid[], text) to authenticated;
revoke all on function public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[], text) from public;
grant execute on function public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[], text) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.sirath_book(p_character_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'sirath_internal'
AS $function$
declare
  c public.characters;
  squad_label text;
  mods jsonb := '{}'::jsonb;
  skill text;
  sessions_sq uuid[];
  latest uuid;
  seen uuid;
  result jsonb;
  entries jsonb := '[]'::jsonb;
  links jsonb := '[]'::jsonb;
  new_ids jsonb := '[]'::jsonb;
  check_ids jsonb := '[]'::jsonb;
  session_ids jsonb := '[]'::jsonb;
  tokens jsonb := '{}'::jsonb;
  token_n int := 0;
  e record;
  f record;
  ln record;
  facts jsonb;
  aliases text[];
  known boolean;
  extra int;
  passive int;
  roll int;
  how text;
  bonus jsonb;
  body text;
  entry_rank int;
  is_new boolean;
  from_session boolean;
  hint jsonb;
  chits text;
  last_meet jsonb;
  learned int := 0;
  passives jsonb := '{}'::jsonb;
  lead jsonb;
  last_session jsonb;
  latest_label jsonb;
begin
  if auth.uid() is null then
    raise exception 'not allowed';
  end if;
  select * into c from public.characters where id = p_character_id;
  if not found then
    raise exception 'not allowed';
  end if;
  if c.user_id is distinct from auth.uid() and not (public.is_dm() or public.is_staff()) then
    raise exception 'not allowed';
  end if;

  foreach skill in array array['history', 'medicine', 'culture', 'alchemy', 'nature', 'survival']
  loop
    mods := mods || jsonb_build_object(skill, sirath_internal.skill_modifier(c.id, skill));
    passives := passives || jsonb_build_object(skill, 10 + sirath_internal.skill_modifier(c.id, skill));
  end loop;

  select name into squad_label from public.squads where id = c.squad_id;
  select coalesce(array_agg(s.id order by s.created_at, s.id), '{}')
    into sessions_sq
  from public.sessions s
  where s.squad_id = c.squad_id and s.guild_id = c.guild_id;
  if array_length(sessions_sq, 1) is null then
    latest := null;
  else
    latest := sessions_sq[array_length(sessions_sq, 1)];
  end if;

  select seen_session into seen from (
    select session_id as seen_session from public.story_badge_seen
    where character_id = c.id and session_id = latest
  ) q;

  for e in
    select * from public.story_entries
    where guild_id = c.guild_id
      and editorial_status in ('canon', 'draft')
      and sirath_internal.entry_visible_to(id, c.id)
    order by display_name
  loop
    learned := learned + 1;
    facts := '{"common":[],"recall":[],"sealed":[],"uncovered":[]}'::jsonb;
    aliases := coalesce(e.aliases, '{}');
    is_new := false;
    from_session := false;
    entry_rank := 0;

    if exists (
      select 1 from public.story_reveals r
      where r.entry_id = e.id and r.source_session_id = latest
        and ((r.scope = 'character' and r.scope_id = c.id) or (r.scope = 'squad' and r.scope_id is not distinct from c.squad_id))
    ) then
      is_new := latest is not null;
      from_session := latest is not null;
    end if;

    for f in
      select p.*, t.body, t.pull_quote, t.adds_aliases
      from public.story_fact_public p
      join public.story_fact_text t on t.fact_id = p.id
      where p.entry_id = e.id
        and (
          p.editorial_status = 'canon'
          or (p.editorial_status = 'draft' and sirath_internal.character_knows_fact(c.id, p.id))
        )
      order by p.tier, p.id
    loop
      known := sirath_internal.character_knows_fact(c.id, f.id);
      if f.tier = 'common' then
        body := sirath_internal.player_text(sirath_internal.scrub_body(f.body, c.id, tokens));
        -- scrub_body updates tokens via a session guc. See function.
        tokens := coalesce(nullif(current_setting('sirath.tokens', true), ''), '{}')::jsonb;
        if body is null then
          continue;
        end if;
        facts := jsonb_set(facts, '{common}', (facts->'common') || jsonb_build_array(jsonb_build_object(
          'id', f.id, 'body', body, 'pull_quote', f.pull_quote
        )));
        aliases := aliases || coalesce(f.adds_aliases, '{}');
      elsif f.tier in ('baseline', 'roll') then
        extra := sirath_internal.culture_extra(c.id, f.skill, f.culture_key);
        passive := 10 + (mods ->> f.skill)::int + extra;
        roll := sirath_internal.best_roll(c.id, e.id, f.skill);
        how := null;
        if f.tier = 'baseline' and passive >= coalesce(f.dc, 99) then
          how := 'passive';
        elsif roll is not null and roll + extra >= coalesce(f.dc, 99) then
          how := 'roll';
        end if;
        if how is not null then
          if extra > 0 then
            bonus := jsonb_build_object(
              'own_culture', case when f.culture_key is not null and f.culture_key = any (coalesce((select cultures from public.character_knowledge where character_id = c.id), '{}')) then (select culture_bonus_own from public.story_rules where id = 1) else 0 end,
              'knows_language', extra - case when f.culture_key is not null and f.culture_key = any (coalesce((select cultures from public.character_knowledge where character_id = c.id), '{}')) then (select culture_bonus_own from public.story_rules where id = 1) else 0 end,
              'total', extra
            );
          else
            bonus := null;
          end if;
          body := sirath_internal.player_text(sirath_internal.scrub_body(f.body, c.id, coalesce(nullif(current_setting('sirath.tokens', true), ''), '{}')::jsonb));
          tokens := coalesce(nullif(current_setting('sirath.tokens', true), ''), '{}')::jsonb;
          if body is null then
            continue;
          end if;
          facts := jsonb_set(facts, '{recall}', (facts->'recall') || jsonb_build_array(jsonb_build_object(
            'id', f.id,
            'body', body,
            'skill', f.skill,
            'skill_label', initcap(f.skill),
            'how', how,
            'dc', f.dc,
            'bonus', bonus,
            'dc_is_placeholder', f.dc_is_placeholder,
            'pull_quote', f.pull_quote
          )));
          aliases := aliases || coalesce(f.adds_aliases, '{}');
        else
          facts := jsonb_set(facts, '{sealed}', (facts->'sealed') || jsonb_build_array(jsonb_build_object(
            'skill', f.skill,
            'skill_label', initcap(f.skill),
            'dc', f.dc,
            'dc_is_placeholder', f.dc_is_placeholder,
            'teaser', coalesce(nullif(f.teaser, ''), 'More you might recall.'),
            'opens_by', case when f.tier = 'roll'
              then initcap(f.skill) || ' roll'
              else initcap(f.skill) || ' roll (or a higher passive ' || initcap(f.skill) || ')'
            end
          )));
        end if;
      elsif f.tier = 'discovery' and known then
        body := sirath_internal.player_text(sirath_internal.scrub_body(f.body, c.id, coalesce(nullif(current_setting('sirath.tokens', true), ''), '{}')::jsonb));
        tokens := coalesce(nullif(current_setting('sirath.tokens', true), ''), '{}')::jsonb;
        if body is null then
          continue;
        end if;
        facts := jsonb_set(facts, '{uncovered}', (facts->'uncovered') || jsonb_build_array(jsonb_build_object(
          'id', f.id, 'body', body, 'pull_quote', f.pull_quote,
          'session', (
            select jsonb_build_object('id', s.id, 'label', s.title, 'date', s.scheduled_at)
            from public.story_reveals r
            left join public.sessions s on s.id = r.source_session_id
            where r.fact_id = f.id
              and ((r.scope = 'character' and r.scope_id = c.id) or (r.scope = 'squad' and r.scope_id is not distinct from c.squad_id))
            order by r.revealed_at desc
            limit 1
          )
        )));
        aliases := aliases || coalesce(f.adds_aliases, '{}');
        if exists (
          select 1 from public.story_reveals r
          where r.fact_id = f.id and r.source_session_id = latest
            and ((r.scope = 'character' and r.scope_id = c.id) or (r.scope = 'squad' and r.scope_id is not distinct from c.squad_id))
        ) then
          is_new := latest is not null;
          from_session := latest is not null;
        end if;
      end if;
    end loop;

    if latest is not null and exists (
      select 1 from public.story_checks ck
      where ck.character_id = c.id and ck.entry_id = e.id and ck.session_id = latest
    ) then
      is_new := true;
      check_ids := check_ids || to_jsonb(e.id);
    end if;
    if is_new then
      new_ids := new_ids || to_jsonb(e.id);
    end if;
    if from_session then
      session_ids := session_ids || to_jsonb(e.id);
    end if;

    hint := null;
    if e.faction_hint_id is not null and sirath_internal.entry_visible_to(e.faction_hint_id, c.id) then
      select jsonb_build_object('id', h.id, 'name', h.display_name) into hint
      from public.story_entries h where h.id = e.faction_hint_id;
    end if;

    select jsonb_build_object('id', s.id, 'label', s.title, 'date', to_char(s.scheduled_at, 'YYYY-MM-DD'))
      into last_meet
    from public.story_reveals r
    join public.sessions s on s.id = r.source_session_id
    where r.entry_id = e.id and r.source = 'meeting'
      and ((r.scope = 'character' and r.scope_id = c.id) or (r.scope = 'squad' and r.scope_id is not distinct from c.squad_id))
    order by r.revealed_at desc
    limit 1;

    entries := entries || jsonb_build_array(jsonb_build_object(
      'id', e.id,
      'kind', e.kind,
      'display_name', e.display_name,
      'aliases', to_jsonb(aliases),
      'tags', to_jsonb(coalesce(e.tags, '{}')),
      'hearsay', e.hearsay,
      'voice_line', e.voice_line,
      'image', e.image,
      'ward', e.ward,
      'faction_hint', hint,
      'chits', null,
      'last_encounter', last_meet,
      'learned_rank', entry_rank,
      'tiers', facts
    ));
  end loop;

  for ln in
    select * from public.story_links
    where guild_id = c.guild_id and editorial_status = 'canon'
      and (sirath_internal.entry_visible_to(from_entry_id, c.id) or sirath_internal.entry_visible_to(to_entry_id, c.id))
  loop
    links := links || jsonb_build_array(jsonb_build_object(
      'from', sirath_internal.link_end(ln.from_entry_id, c.id),
      'to', sirath_internal.link_end(ln.to_entry_id, c.id),
      'label', ln.label
    ));
  end loop;

  if latest is not null then
    select jsonb_build_object('id', s.id, 'label', s.title, 'date', to_char(s.scheduled_at, 'YYYY-MM-DD'))
      into latest_label
    from public.sessions s where s.id = latest;
  end if;

  select jsonb_agg(l.text) into lead from (
    select value as text from jsonb_array_elements_text('[]'::jsonb)
  ) l;
  lead := '[]'::jsonb;

  last_session := null;
  result := jsonb_build_object(
    'viewer', jsonb_build_object(
      'character_id', c.id,
      'label', c.name,
      'passive_history', (passives ->> 'history')::int,
      'passives', passives,
      'squad', coalesce(squad_label, '')
    ),
    'is_new_recruit', latest is null,
    'entries', entries,
    'links', links,
    'unknown_nouns', jsonb_build_object(
      'person', 'someone you haven''t identified',
      'place', 'a place you haven''t learned',
      'faction', 'a group you haven''t learned',
      'thing', 'something you haven''t identified',
      'event', 'something you haven''t learned',
      'creature', 'a creature you haven''t identified'
    ),
    'home', jsonb_build_object(
      'learned_count', learned,
      'latest_session', latest_label,
      'last_session', last_session,
      'open_leads', lead,
      'new_entry_ids', new_ids,
      'new_from_checkin_ids', check_ids,
      'new_from_session_ids', session_ids,
      'badge_cleared', seen is not null
    ),
    'chit_note', (select chit_note from public.story_rules where id = 1)
  );
  return sirath_internal.scrub_player_json(result);
end;
$function$;
