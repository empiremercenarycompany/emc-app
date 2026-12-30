-- Live DM dashboard. Additive. Not applied to a hosted project by this change.
-- Prep files, live state, notes mapping, and reveals stay DM/admin only.
-- After apply, set the intake write secret in SQL. Do not commit it:
--   update public.dm_prep_intake_runtime
--   set write_secret = '<EMC_DM_PREP_INTAKE_SECRET>'
--   where id = 1;

create table public.dm_prep_intake_runtime (
  id int primary key check (id = 1),
  write_secret text
);

comment on table public.dm_prep_intake_runtime is
  'Server-to-server prep intake secret. Must equal EMC_DM_PREP_INTAKE_SECRET. No API role can read this table.';

insert into public.dm_prep_intake_runtime (id, write_secret) values (1, null);

alter table public.dm_notes
  add column if not exists dashboard_scene_key text;

comment on column public.dm_notes.dashboard_scene_key is
  'When set, the note belongs to the live DM dashboard and is hidden from other staff.';

create table public.dm_dashboard_inbox (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  source_doc_id text,
  filename text not null,
  content_hash text not null,
  original bytea not null,
  parsed jsonb,
  warnings jsonb not null default '[]'::jsonb,
  error text not null,
  created_at timestamptz not null default now()
);

create table public.dm_dashboard_versions (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  version_number int not null check (version_number >= 1),
  status text not null check (status in ('active', 'pending', 'superseded')),
  source_doc_id text,
  filename text not null,
  content_hash text not null,
  original bytea not null,
  parsed jsonb not null,
  warnings jsonb not null default '[]'::jsonb,
  squad_ids uuid[] not null default '{}',
  imported_by uuid references public.profiles (id),
  imported_at timestamptz not null default now(),
  unique (session_id, version_number),
  unique (session_id, content_hash)
);

create table public.dm_dashboard_live (
  session_id uuid not null references public.sessions (id) on delete cascade,
  squad_id uuid not null references public.squads (id) on delete cascade,
  guild_id uuid not null references public.guilds (id) on delete cascade,
  current_scene_id text,
  clock_started_at timestamptz,
  clock_paused_at timestamptz,
  clock_paused_ms bigint not null default 0,
  clock_running boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (session_id, squad_id)
);

create table public.dm_dashboard_signoffs (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  item_key text not null,
  decision text not null check (decision in ('approve', 'reject', 'hold')),
  suggestion text,
  why text,
  rebuttal text,
  mitigation text,
  source text,
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz not null default now(),
  unique (session_id, item_key)
);

create table public.dm_dashboard_facts (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  scene_id text,
  player_text text not null,
  kind text not null default 'truth' check (kind in ('truth', 'rumor', 'false')),
  recipients text not null default 'attending',
  approved boolean not null default false,
  story_entry_id uuid references public.story_entries (id) on delete set null,
  story_fact_id uuid references public.story_fact_public (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.dm_dashboard_knowledge (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  fact_id uuid not null references public.dm_dashboard_facts (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  wording text not null,
  kind text not null check (kind in ('truth', 'rumor', 'false')),
  scene_id text,
  learned_at timestamptz not null default now(),
  unique (fact_id, character_id)
);

create table public.dm_dashboard_images (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  session_id uuid references public.sessions (id) on delete cascade,
  version_id uuid references public.dm_dashboard_versions (id) on delete cascade,
  npc_name text,
  name text not null,
  mime text not null,
  bytes bytea not null
);

create index dm_dashboard_versions_session on public.dm_dashboard_versions (session_id, status);
create index dm_dashboard_inbox_guild on public.dm_dashboard_inbox (guild_id, created_at desc);
create index dm_dashboard_facts_session on public.dm_dashboard_facts (session_id);
create index dm_notes_dashboard_scene on public.dm_notes (session_id, dashboard_scene_key);

alter table public.dm_prep_intake_runtime enable row level security;
alter table public.dm_dashboard_inbox enable row level security;
alter table public.dm_dashboard_versions enable row level security;
alter table public.dm_dashboard_live enable row level security;
alter table public.dm_dashboard_signoffs enable row level security;
alter table public.dm_dashboard_facts enable row level security;
alter table public.dm_dashboard_knowledge enable row level security;
alter table public.dm_dashboard_images enable row level security;

create policy dm_prep_intake_runtime_none on public.dm_prep_intake_runtime
  for select to authenticated using (false);

create policy dm_dashboard_inbox_dm on public.dm_dashboard_inbox
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

create policy dm_dashboard_versions_dm on public.dm_dashboard_versions
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

create policy dm_dashboard_live_dm on public.dm_dashboard_live
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

create policy dm_dashboard_signoffs_dm on public.dm_dashboard_signoffs
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

create policy dm_dashboard_facts_dm on public.dm_dashboard_facts
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

create policy dm_dashboard_knowledge_dm on public.dm_dashboard_knowledge
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

create policy dm_dashboard_images_dm on public.dm_dashboard_images
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

create policy dm_notes_dashboard_closed on public.dm_notes
  as restrictive
  for all
  to authenticated
  using (dashboard_scene_key is null or public.is_dm() or public.is_admin())
  with check (dashboard_scene_key is null or public.is_dm() or public.is_admin());

revoke all on public.dm_prep_intake_runtime from public, anon, authenticated, service_role;
revoke all on public.dm_dashboard_inbox from public, anon, authenticated;
revoke all on public.dm_dashboard_versions from public, anon, authenticated;
revoke all on public.dm_dashboard_live from public, anon, authenticated;
revoke all on public.dm_dashboard_signoffs from public, anon, authenticated;
revoke all on public.dm_dashboard_facts from public, anon, authenticated;
revoke all on public.dm_dashboard_knowledge from public, anon, authenticated;
revoke all on public.dm_dashboard_images from public, anon, authenticated;

grant select, insert, update, delete on public.dm_dashboard_inbox to authenticated;
grant select, insert, update, delete on public.dm_dashboard_versions to authenticated;
grant select, insert, update, delete on public.dm_dashboard_live to authenticated;
grant select, insert, update, delete on public.dm_dashboard_signoffs to authenticated;
grant select, insert, update, delete on public.dm_dashboard_facts to authenticated;
grant select, insert, update, delete on public.dm_dashboard_knowledge to authenticated;
grant select, insert, update, delete on public.dm_dashboard_images to authenticated;

create or replace function public.dm_prep_secret_ok(p_secret text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_expected text;
begin
  select btrim(write_secret) into v_expected from public.dm_prep_intake_runtime where id = 1;
  if v_expected is null or char_length(v_expected) < 16 then
    return false;
  end if;
  return btrim(coalesce(p_secret, '')) = v_expected;
end;
$$;

create or replace function public.dm_company_guild()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.guilds where slug = 'emc' limit 1;
$$;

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
  p_squad_names text[]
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
  v_existing public.dm_dashboard_versions;
  v_live boolean := false;
  v_version int;
  v_id uuid;
  v_status text;
  v_original bytea;
begin
  if not public.dm_prep_secret_ok(p_secret) then
    raise exception 'not allowed';
  end if;
  v_guild := public.dm_company_guild();
  if v_guild is null then
    raise exception 'company missing';
  end if;
  v_original := decode(p_original_b64, 'base64');

  if p_parse_error is not null or p_session_date is null then
    insert into public.dm_dashboard_inbox (guild_id, source_doc_id, filename, content_hash, original, parsed, warnings, error)
    values (v_guild, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash, v_original, p_parsed, coalesce(p_warnings, '[]'::jsonb), coalesce(p_parse_error, 'The session could not be matched.'));
    return jsonb_build_object('ok', false, 'inbox', true, 'error', coalesce(p_parse_error, 'The session could not be matched.'), 'warnings', coalesce(p_warnings, '[]'::jsonb));
  end if;

  select coalesce(array_agg(s.id), '{}') into v_squad_ids
  from public.squads s
  where s.guild_id = v_guild
    and exists (
      select 1 from unnest(coalesce(p_squad_names, '{}')) as name
      where lower(btrim(s.name)) = lower(btrim(name))
    );

  select count(*) into v_count
  from public.sessions s
  where s.guild_id = v_guild
    and s.session_date = p_session_date
    and (
      coalesce(array_length(v_squad_ids, 1), 0) = 0
      or s.squad_id is null
      or s.squad_id = any (v_squad_ids)
    );

  if v_count <> 1 then
    insert into public.dm_dashboard_inbox (guild_id, source_doc_id, filename, content_hash, original, parsed, warnings, error)
    values (
      v_guild, p_source_doc_id, coalesce(p_filename, 'prep.docx'), p_content_hash, v_original, p_parsed, coalesce(p_warnings, '[]'::jsonb),
      case when v_count = 0 then 'No session matches that date.' else 'More than one session matches that date.' end
    );
    return jsonb_build_object(
      'ok', false,
      'inbox', true,
      'error', case when v_count = 0 then 'No session matches that date.' else 'More than one session matches that date.' end,
      'warnings', coalesce(p_warnings, '[]'::jsonb)
    );
  end if;

  select s.id into v_session
  from public.sessions s
  where s.guild_id = v_guild
    and s.session_date = p_session_date
    and (
      coalesce(array_length(v_squad_ids, 1), 0) = 0
      or s.squad_id is null
      or s.squad_id = any (v_squad_ids)
    )
  limit 1;

  select * into v_existing
  from public.dm_dashboard_versions
  where session_id = v_session and content_hash = p_content_hash;
  if found then
    return jsonb_build_object('ok', true, 'reused', true, 'session_id', v_session, 'version_id', v_existing.id, 'status', v_existing.status, 'warnings', coalesce(p_warnings, '[]'::jsonb));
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

  if v_squad_ids is not null then
    insert into public.dm_dashboard_live (session_id, squad_id, guild_id, current_scene_id)
    select v_session, squad_id, v_guild, null
    from unnest(v_squad_ids) as squad_id
    on conflict (session_id, squad_id) do nothing;
  end if;

  return jsonb_build_object(
    'ok', true,
    'reused', false,
    'session_id', v_session,
    'version_id', v_id,
    'status', v_status,
    'warnings', coalesce(p_warnings, '[]'::jsonb)
  );
end;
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
    and c.squad_id is not distinct from p_squad_id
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

revoke all on function public.dm_prep_secret_ok(text) from public, anon, authenticated;
revoke all on function public.dm_company_guild() from public, anon, authenticated;
revoke all on function public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[]) from public;
grant execute on function public.dm_prep_intake(text, text, text, text, text, jsonb, jsonb, text, date, text[]) to anon, authenticated;
revoke all on function public.dm_dashboard_reveal_fact(uuid, uuid, uuid) from public, anon;
grant execute on function public.dm_dashboard_reveal_fact(uuid, uuid, uuid) to authenticated;
