-- Character claims: link a placeholder-owned officer character to a real player profile.
-- v2, 2026-12-08. Matches John's answers of Dec 8, 2026:
--   claim codes, with assign by email on the same DM screen as a fallback;
--   14 days, one open code per character;
--   if the receiving player already has a character, ask first; on confirm, archive the old one (never delete).
--
-- What changes:
--   * New tables: placeholder_profiles (seeded with 6 ids), character_claims, character_claim_attempts, character_owner_audit.
--   * New nullable columns on characters: archived_at, archived_from_user_id.
--   * characters_user_id_key is recreated as the SAME unique (user_id) constraint, now
--     DEFERRABLE INITIALLY IMMEDIATE, so the transfer function can swap two owners in one
--     transaction. Behaviour everywhere else is unchanged (checked immediately).
--     Nothing uses ON CONFLICT (user_id) on characters, and nothing references characters.user_id.
--   * protect_character_write() keeps its current body plus one gated branch for owner transfers.
--   * New functions (security definer). No existing row is updated or deleted by this migration.
--
-- Archive model (fits one character per profile):
--   When player X confirms an overwrite, X's current character A is moved to the placeholder
--   profile P that the claimed officer O just left, and A.archived_at / A.archived_from_user_id are set.
--   O moves to X. All goals, logs, ledger rows and notes stay on their character_id. Nothing is deleted.
--   Both moves are written to character_owner_audit.
--
-- Rules baked in:
--   * Only a character whose current owner is listed in placeholder_profiles (seeded with the
--     six @example.test officer accounts) and that is not archived can be issued a code or assigned.
--   * A real player's character can only ever move as the archived half of a confirmed overwrite.
--   * Receiver must be a member of the same guild and not a placeholder profile.
--   * An old character that sits in a squad is not archived automatically; the DM moves it first.
--   * Codes are stored only as SHA-256 hashes (core sha256(), no extension needed).
--   * Players have no select on claim tables or attempts. Staff read the audit.

-- ============================================================
-- 1. Columns and constraint
-- ============================================================

alter table public.characters
  add column archived_at timestamptz,
  add column archived_from_user_id uuid references public.profiles (id) on delete set null;

comment on column public.characters.archived_at is
  'Set when a player confirmed replacing this character with a claimed officer. The row is kept with all its goals and logs. Owned by a placeholder profile while archived. Hide archived rows from player lists.';
comment on column public.characters.archived_from_user_id is
  'The player who owned this character before it was archived.';

alter table public.characters drop constraint characters_user_id_key;
alter table public.characters
  add constraint characters_user_id_key unique (user_id) deferrable initially immediate;

-- ============================================================
-- 2. Tables
-- ============================================================

-- Holding accounts. A character can be claimed only while its owner is listed here,
-- and an archived character is parked on one. Seeded from the six placeholder officer
-- accounts that exist today (player role, @example.test). Inserting a profile id is the
-- only write; no profile row is changed.
create table public.placeholder_profiles (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  note text not null default '',
  created_at timestamptz not null default now()
);
comment on table public.placeholder_profiles is
  'Holding accounts for officer sheets and archived characters. Staff select only. Add rows in SQL.';

insert into public.placeholder_profiles (profile_id, note)
select p.id, 'officer placeholder'
from public.profiles p
where p.app_role = 'player' and lower(p.email) like '%@example.test'
on conflict do nothing;

create table public.character_claims (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  code_hash text not null unique,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  claimed_by uuid references public.profiles (id),
  claimed_at timestamptz,
  revoked_at timestamptz
);
comment on table public.character_claims is
  'One-time DM-issued claim codes, 14 days. Hash only. Players have no select. Staff use dm_list_claimable_characters.';

create unique index character_claims_one_open
  on public.character_claims (character_id)
  where claimed_at is null and revoked_at is null;

create table public.character_claim_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  attempted_at timestamptz not null default now(),
  ok boolean not null
);
comment on table public.character_claim_attempts is
  'Rate limit for claim_character and claim_character_preview. Stores no code text.';
create index character_claim_attempts_user_time
  on public.character_claim_attempts (user_id, attempted_at desc);

create table public.character_owner_audit (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  from_user_id uuid references public.profiles (id) on delete set null,
  to_user_id uuid references public.profiles (id) on delete set null,
  method text not null check (method in ('claim_code', 'dm_assign', 'archive')),
  actor_id uuid references public.profiles (id) on delete set null,
  claim_id uuid references public.character_claims (id) on delete set null,
  related_character_id uuid references public.characters (id) on delete set null,
  created_at timestamptz not null default now()
);
comment on table public.character_owner_audit is
  'Append-only record of every owner change. archive rows point at the officer that replaced them. Staff select only.';

alter table public.placeholder_profiles enable row level security;
alter table public.character_claims enable row level security;
alter table public.character_claim_attempts enable row level security;
alter table public.character_owner_audit enable row level security;

revoke all on public.placeholder_profiles, public.character_claims, public.character_claim_attempts, public.character_owner_audit
  from public, anon, authenticated;

-- Every table needs a policy (rls.test.sql). Claims and attempts are function-only: deny all.
create policy character_claims_no_direct on public.character_claims
  for all to authenticated using (false) with check (false);
create policy character_claim_attempts_no_direct on public.character_claim_attempts
  for all to authenticated using (false) with check (false);

grant select on public.placeholder_profiles to authenticated;
create policy placeholder_profiles_staff_select on public.placeholder_profiles
  for select to authenticated
  using (public.is_dm() or public.is_admin());

grant select on public.character_owner_audit to authenticated;
create policy character_owner_audit_staff_select on public.character_owner_audit
  for select to authenticated
  using (public.is_dm() or public.is_admin());

-- ============================================================
-- 3. Trigger guard (current live body + transfer branch)
-- ============================================================

create or replace function public.protect_character_write()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if current_setting('emc.character_create', true) is distinct from 'on' then
      raise exception 'Characters are created with create_character';
    end if;
    return new;
  end if;
  if current_setting('emc.owner_transfer', true) = 'on' then
    -- A transfer may change only the owner and the archive marks.
    if (to_jsonb(new) - 'user_id' - 'archived_at' - 'archived_from_user_id')
       is distinct from (to_jsonb(old) - 'user_id' - 'archived_at' - 'archived_from_user_id') then
      raise exception 'An owner transfer changes only the owner';
    end if;
    return new;
  end if;
  if new.user_id is distinct from old.user_id then
    raise exception 'Character owner cannot change';
  end if;
  if new.archived_at is distinct from old.archived_at
     or new.archived_from_user_id is distinct from old.archived_from_user_id then
    raise exception 'Archive marks change only through a character claim';
  end if;
  if current_setting('emc.progression_write', true) = 'on' then
    return new;
  end if;
  if new.strength is distinct from old.strength
     or new.dexterity is distinct from old.dexterity
     or new.constitution is distinct from old.constitution
     or new.intelligence is distinct from old.intelligence
     or new.wisdom is distinct from old.wisdom
     or new.charisma is distinct from old.charisma
     or new.physical_points is distinct from old.physical_points
     or new.constitution_points is distinct from old.constitution_points
     or new.mental_points is distinct from old.mental_points
     or new.social_points is distinct from old.social_points
     or new.free_points is distinct from old.free_points
  then
    raise exception 'Ability scores and point pools can only change through company functions';
  end if;
  if current_setting('emc.staff_write', true) = 'on' then
    return new;
  end if;
  if new.guild_id is distinct from old.guild_id
     or new.squad_id is distinct from old.squad_id
     or new.class is distinct from old.class
     or new.level is distinct from old.level
     or new.rank is distinct from old.rank
     or new.inducted_at is distinct from old.inducted_at
     or new.subclass_name is distinct from old.subclass_name
     or new.subclass_features is distinct from old.subclass_features
     or new.subclass_spells is distinct from old.subclass_spells
  then
    raise exception 'Level, class, rank, squad, and subclass change through company functions';
  end if;
  return new;
end;
$$;

-- ============================================================
-- 4. Internal helpers (no API grant)
-- ============================================================

create or replace function public._is_placeholder_profile(p_user uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.placeholder_profiles where profile_id = p_user);
$$;

create or replace function public._claim_code_hash(p_code text)
returns text language sql immutable set search_path = public
as $$
  select encode(sha256(convert_to(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex');
$$;

-- Checks a move without changing anything. Returns what the confirm screen needs.
create or replace function public._transfer_check(p_character_id uuid, p_to_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_officer public.characters%rowtype;
  v_current public.characters%rowtype;
begin
  select * into v_officer from public.characters where id = p_character_id;
  if not found or v_officer.archived_at is not null
     or not public._is_placeholder_profile(v_officer.user_id) then
    raise exception 'That character cannot be linked';
  end if;
  if not exists (select 1 from public.profiles where id = p_to_user)
     or public._is_placeholder_profile(p_to_user) then
    raise exception 'Link to a real player profile';
  end if;
  if not exists (
    select 1 from public.guild_memberships where user_id = p_to_user and guild_id = v_officer.guild_id
  ) then
    raise exception 'That profile is not in this company';
  end if;
  select * into v_current from public.characters where user_id = p_to_user;
  if found and v_current.squad_id is not null then
    raise exception 'Your current character is in a squad. Ask the DM to move it first.';
  end if;
  return jsonb_build_object(
    'character_name', v_officer.name,
    'has_character', v_current.id is not null,
    'current_character_name', v_current.name
  );
end;
$$;

create or replace function public._transfer_character_owner(
  p_character_id uuid, p_to_user uuid, p_overwrite boolean,
  p_method text, p_actor uuid, p_claim_id uuid
) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_officer public.characters%rowtype;
  v_current public.characters%rowtype;
  v_from uuid;
begin
  -- Lock the officer, then the receiver's current character, in a fixed order.
  select * into v_officer from public.characters where id = p_character_id for update;
  perform public._transfer_check(p_character_id, p_to_user);
  v_from := v_officer.user_id;
  select * into v_current from public.characters where user_id = p_to_user for update;

  if v_current.id is not null and not coalesce(p_overwrite, false) then
    return jsonb_build_object('ok', false, 'needs_overwrite', true,
      'character_name', v_officer.name, 'current_character_name', v_current.name);
  end if;

  set constraints public.characters_user_id_key deferred;
  perform set_config('emc.owner_transfer', 'on', true);

  if v_current.id is not null then
    update public.characters
       set user_id = v_from, archived_at = now(), archived_from_user_id = p_to_user
     where id = v_current.id;
  end if;
  update public.characters set user_id = p_to_user where id = p_character_id;

  perform set_config('emc.owner_transfer', 'off', true);
  set constraints public.characters_user_id_key immediate;

  update public.guild_memberships set character_id = null
   where user_id = v_from and guild_id = v_officer.guild_id;
  update public.guild_memberships set character_id = p_character_id
   where user_id = p_to_user and guild_id = v_officer.guild_id;

  insert into public.character_owner_audit
    (character_id, from_user_id, to_user_id, method, actor_id, claim_id, related_character_id)
  values (p_character_id, v_from, p_to_user, p_method, p_actor, p_claim_id, v_current.id);

  if v_current.id is not null then
    insert into public.character_owner_audit
      (character_id, from_user_id, to_user_id, method, actor_id, claim_id, related_character_id)
    values (v_current.id, p_to_user, v_from, 'archive', p_actor, p_claim_id, p_character_id);
  end if;

  return jsonb_build_object('ok', true, 'character_id', p_character_id,
    'archived_character_id', v_current.id);
end;
$$;

-- ============================================================
-- 5. DM functions
-- ============================================================

create or replace function public.dm_list_claimable_characters()
returns table (character_id uuid, character_name text, squad_name text,
               open_code_expires_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'DM role required';
  end if;
  return query
  select c.id, c.name, s.name,
         (select k.expires_at from public.character_claims k
           where k.character_id = c.id and k.claimed_at is null and k.revoked_at is null
             and k.expires_at > now())
  from public.characters c
  left join public.squads s on s.id = c.squad_id
  where c.archived_at is null
    and public._is_placeholder_profile(c.user_id)
    and public.is_member(c.guild_id)
  order by c.name;
end;
$$;

-- Issue or reissue. Any open code for the character is cancelled first.
create or replace function public.dm_issue_character_claim(p_character_id uuid)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_char public.characters%rowtype;
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  v_code text := '';
  v_expires timestamptz;
  i int;
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'DM role required';
  end if;
  select * into v_char from public.characters where id = p_character_id;
  if not found or not public.is_member(v_char.guild_id) then
    raise exception 'Character not found';
  end if;
  if v_char.archived_at is not null or not public._is_placeholder_profile(v_char.user_id) then
    raise exception 'This character already belongs to a player';
  end if;

  update public.character_claims set revoked_at = now()
   where character_id = p_character_id and claimed_at is null and revoked_at is null;

  -- 10 characters from 31 symbols. Skip the version and variant bytes of each uuid (6, 8, 22, 24).
  for i in 0..31 loop
    exit when length(v_code) = 10;
    if i not in (6, 8, 22, 24) then
      v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) % length(v_alphabet)), 1);
    end if;
  end loop;

  insert into public.character_claims (character_id, code_hash, created_by)
  values (p_character_id, public._claim_code_hash(v_code), auth.uid())
  returning expires_at into v_expires;

  -- Shown once. Never stored in plain text.
  return jsonb_build_object('code', substr(v_code, 1, 5) || '-' || substr(v_code, 6, 5),
                            'expires_at', v_expires);
end;
$$;

create or replace function public.dm_revoke_character_claim(p_character_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'DM role required';
  end if;
  update public.character_claims k set revoked_at = now()
   where k.character_id = p_character_id and k.claimed_at is null and k.revoked_at is null
     and exists (select 1 from public.characters c where c.id = p_character_id and public.is_member(c.guild_id));
end;
$$;

-- Fallback step 1: look up a signed-in player by email. Returns display name for the DM to confirm,
-- and whether they already have a character (so the screen can warn about the overwrite).
create or replace function public.dm_preview_assign(p_character_id uuid, p_email text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_check jsonb;
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'DM role required';
  end if;
  if not exists (select 1 from public.characters c where c.id = p_character_id and public.is_member(c.guild_id)) then
    raise exception 'Character not found';
  end if;
  select * into v_profile from public.profiles
   where lower(email) = lower(btrim(p_email)) and not public._is_placeholder_profile(id);
  if not found then
    return jsonb_build_object('found', false);
  end if;
  v_check := public._transfer_check(p_character_id, v_profile.id);
  return v_check || jsonb_build_object('found', true, 'profile_id', v_profile.id,
                                       'display_name', v_profile.display_name);
end;
$$;

-- Fallback step 2: assign. If the player already has a character, p_overwrite must be true.
create or replace function public.dm_assign_character(p_character_id uuid, p_profile_id uuid, p_overwrite boolean default false)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not (public.is_dm() or public.is_admin()) then
    raise exception 'DM role required';
  end if;
  if not exists (select 1 from public.characters c where c.id = p_character_id and public.is_member(c.guild_id)) then
    raise exception 'Character not found';
  end if;
  v_result := public._transfer_character_owner(p_character_id, p_profile_id, p_overwrite, 'dm_assign', auth.uid(), null);
  if (v_result->>'ok')::boolean then
    update public.character_claims set revoked_at = now()
     where character_id = p_character_id and claimed_at is null and revoked_at is null;
  end if;
  return v_result;
end;
$$;

-- ============================================================
-- 6. Player functions
-- ============================================================

create or replace function public._claim_rate_limited(p_user uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select (select count(*) from public.character_claim_attempts
           where user_id = p_user and not ok and attempted_at > now() - interval '15 minutes') >= 5;
$$;

-- Look before claiming: which officer the code is for, and whether the player would replace a character.
create or replace function public.claim_character_preview(p_code text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_claim public.character_claims%rowtype;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;
  if public._claim_rate_limited(v_user) then
    raise exception 'Too many tries. Wait 15 minutes, or ask the DM.';
  end if;
  select * into v_claim from public.character_claims
   where code_hash = public._claim_code_hash(p_code)
     and claimed_at is null and revoked_at is null and expires_at > now();
  if not found then
    insert into public.character_claim_attempts (user_id, ok) values (v_user, false);
    return jsonb_build_object('ok', false, 'message', 'That code did not work. Check it, or ask the DM for a new one.');
  end if;
  return jsonb_build_object('ok', true) || public._transfer_check(v_claim.character_id, v_user);
end;
$$;

-- Claim. If the player already has a character and p_overwrite is false, nothing changes and
-- the result says needs_overwrite. The code is used only on success.
create or replace function public.claim_character(p_code text, p_overwrite boolean default false)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_claim public.character_claims%rowtype;
  v_result jsonb;
begin
  if v_user is null then
    raise exception 'Not authenticated';
  end if;
  if public._claim_rate_limited(v_user) then
    raise exception 'Too many tries. Wait 15 minutes, or ask the DM.';
  end if;

  select * into v_claim from public.character_claims
   where code_hash = public._claim_code_hash(p_code)
     and claimed_at is null and revoked_at is null and expires_at > now()
   for update;
  if not found then
    insert into public.character_claim_attempts (user_id, ok) values (v_user, false);
    return jsonb_build_object('ok', false, 'message', 'That code did not work. Check it, or ask the DM for a new one.');
  end if;

  v_result := public._transfer_character_owner(v_claim.character_id, v_user, p_overwrite, 'claim_code', v_user, v_claim.id);
  if (v_result->>'ok')::boolean then
    update public.character_claims set claimed_by = v_user, claimed_at = now() where id = v_claim.id;
    insert into public.character_claim_attempts (user_id, ok) values (v_user, true);
  end if;
  return v_result;
end;
$$;

-- ============================================================
-- 7. Grants
-- ============================================================

revoke all on function public._is_placeholder_profile(uuid) from public, anon, authenticated;
revoke all on function public._claim_code_hash(text) from public, anon, authenticated;
revoke all on function public._transfer_check(uuid, uuid) from public, anon, authenticated;
revoke all on function public._transfer_character_owner(uuid, uuid, boolean, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public._claim_rate_limited(uuid) from public, anon, authenticated;
revoke all on function public.dm_list_claimable_characters() from public, anon;
revoke all on function public.dm_issue_character_claim(uuid) from public, anon;
revoke all on function public.dm_revoke_character_claim(uuid) from public, anon;
revoke all on function public.dm_preview_assign(uuid, text) from public, anon;
revoke all on function public.dm_assign_character(uuid, uuid, boolean) from public, anon;
revoke all on function public.claim_character_preview(text) from public, anon;
revoke all on function public.claim_character(text, boolean) from public, anon;

grant execute on function public.dm_list_claimable_characters() to authenticated;
grant execute on function public.dm_issue_character_claim(uuid) to authenticated;
grant execute on function public.dm_revoke_character_claim(uuid) to authenticated;
grant execute on function public.dm_preview_assign(uuid, text) to authenticated;
grant execute on function public.dm_assign_character(uuid, uuid, boolean) to authenticated;
grant execute on function public.claim_character_preview(text) to authenticated;
grant execute on function public.claim_character(text, boolean) to authenticated;
