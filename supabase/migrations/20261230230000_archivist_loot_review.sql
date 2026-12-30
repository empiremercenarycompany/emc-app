-- Session loot review. Additive: two new tables and review functions.
-- Nothing here changes inventory or coins until a DM or admin approves a batch.
-- Do not apply this file to a hosted database without John's approval.

create table if not exists public.loot_batches (
  id uuid primary key default gen_random_uuid(),
  session_slug text not null unique,
  session_date date not null,
  title text not null,
  squad_label text,
  source_note text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'dismissed')),
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz
);

create table if not exists public.loot_lines (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.loot_batches (id) on delete cascade,
  line_key text not null,
  kind text not null check (kind in ('item', 'coin')),
  item_name text,
  quantity int not null default 1 check (quantity >= 1),
  coin_kind text not null default 'loot' check (coin_kind in ('reward', 'loot', 'sale', 'purchase', 'transfer', 'adjustment')),
  cp int not null default 0,
  sp int not null default 0,
  ep int not null default 0,
  gp int not null default 0,
  pp int not null default 0,
  owner_type text not null default 'unassigned' check (owner_type in ('character', 'squad', 'company', 'unassigned')),
  character_id uuid references public.characters (id) on delete set null,
  squad_id uuid references public.squads (id) on delete set null,
  owner_label text,
  source_quote text,
  source_time text,
  question text,
  award_quote text,
  award_time text,
  acceptance_quote text,
  acceptance_time text,
  image_url text,
  image_path text,
  dndbeyond_url text,
  dndbeyond_kind text check (dndbeyond_kind is null or dndbeyond_kind in ('official', 'homebrew')),
  decision text not null default 'include' check (decision in ('include', 'skip')),
  status text not null default 'pending' check (status in ('pending', 'applied', 'skipped')),
  applied_ref uuid,
  ledger_row jsonb,
  unique (batch_id, line_key),
  check (kind <> 'item' or nullif(trim(item_name), '') is not null)
);

alter table public.character_items
  add column if not exists award_quote text,
  add column if not exists award_time text,
  add column if not exists acceptance_quote text,
  add column if not exists acceptance_time text,
  add column if not exists image_url text,
  add column if not exists image_path text,
  add column if not exists dndbeyond_url text,
  add column if not exists dndbeyond_kind text;

alter table public.character_items
  drop constraint if exists character_items_dndbeyond_kind_check;
alter table public.character_items
  add constraint character_items_dndbeyond_kind_check
    check (dndbeyond_kind is null or dndbeyond_kind in ('official', 'homebrew'));

create index if not exists idx_loot_lines_batch on public.loot_lines (batch_id);

alter table public.loot_batches enable row level security;
alter table public.loot_lines enable row level security;
grant select on public.loot_batches to authenticated;
grant select on public.loot_lines to authenticated;

create policy loot_batches_dm_select on public.loot_batches
  for select to authenticated using (public.is_dm() or public.is_admin());
create policy loot_lines_dm_select on public.loot_lines
  for select to authenticated using (public.is_dm() or public.is_admin());

create or replace function public.loot_may_review()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_dm() or public.is_admin();
$$;

-- Homebrew catalog rows normally require the DM. Loot approval may add a
-- missing item name for a DM or an admin. Direct table inserts stay DM-only.
create or replace function public.protect_srd_content()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_source text;
begin
  if tg_op = 'DELETE' then
    if old.source = 'srd-5.2' and current_setting('emc.seed', true) is distinct from 'on' then
      raise exception 'SRD rows are not deleted from the app';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.source = 'srd-5.2' and current_setting('emc.seed', true) is distinct from 'on' then
    raise exception 'SRD rows are not edited from the app';
  end if;
  if tg_op = 'INSERT' and new.source = 'srd-5.2' and current_setting('emc.seed', true) is distinct from 'on' then
    raise exception 'SRD rows are loaded by the seed';
  end if;
  if tg_op = 'INSERT' and new.source = 'homebrew' and not public.is_dm()
     and current_setting('emc.loot_catalog', true) is distinct from 'on' then
    raise exception 'Only the DM adds homebrew';
  end if;
  return new;
end;
$$;

create or replace function public.loot_https_url(p_url text)
returns boolean
language sql
immutable
as $$
  select p_url is null
    or trim(p_url) = ''
    or (
      trim(p_url) ~ '^https://[^[:space:]]+$'
      and trim(p_url) !~* '^https://[^/]*@'
    );
$$;

create or replace function public.loot_dndbeyond_url(p_url text)
returns boolean
language sql
immutable
as $$
  select p_url is null
    or trim(p_url) = ''
    or trim(p_url) ~* '^https://(www\.)?dndbeyond\.com(/[^[:space:]]*)?$';
$$;

create or replace function public.loot_require_urls(
  p_image_url text,
  p_dndbeyond_url text,
  p_dndbeyond_kind text
)
returns void
language plpgsql
immutable
as $$
begin
  if not public.loot_https_url(p_image_url) then
    raise exception 'Image URL must use https';
  end if;
  if not public.loot_dndbeyond_url(p_dndbeyond_url) then
    raise exception 'D&D Beyond URL must be an https dndbeyond.com link';
  end if;
  if nullif(trim(p_dndbeyond_url), '') is not null
     and coalesce(p_dndbeyond_kind, '') not in ('official', 'homebrew') then
    raise exception 'Mark the D&D Beyond link official or homebrew';
  end if;
  if nullif(trim(p_dndbeyond_url), '') is null
     and nullif(trim(p_dndbeyond_kind), '') is not null then
    raise exception 'A D&D Beyond mark needs a D&D Beyond URL';
  end if;
end;
$$;

create or replace function public.loot_character_by_name(p_name text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select c.id from public.characters c
  where c.archived_at is null and lower(trim(c.name)) = lower(trim(p_name))
  order by c.created_at
  limit 1;
$$;

create or replace function public.loot_squad_by_name(p_name text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.id from public.squads s
  where lower(trim(s.name)) = lower(trim(p_name))
     or (lower(trim(p_name)) in ('cold cut crew', 'ccc') and lower(s.name) in ('ccc', 'cold cut crew'))
     or (lower(trim(p_name)) in ('red bull monster squad', 'red bull monster', 'rbm') and lower(s.name) in ('rbm', 'red bull monster squad'))
  order by s.created_at
  limit 1;
$$;

-- Shared staging body. Callers decide who may run it.
create or replace function public.stage_loot_batch_internal(p_batch jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch uuid;
  v_status text;
  v_line jsonb;
  v_owner text;
  v_character uuid;
  v_squad uuid;
  v_keys text[] := '{}';
  v_key text;
  v_kind text;
  v_image text;
  v_beyond text;
  v_beyond_kind text;
begin
  if p_batch is null or jsonb_typeof(p_batch) <> 'object' then
    raise exception 'A loot batch must be a JSON object';
  end if;
  if nullif(trim(p_batch ->> 'session_slug'), '') is null then
    raise exception 'session_slug is required';
  end if;
  if nullif(trim(p_batch ->> 'session_date'), '') is null then
    raise exception 'session_date is required';
  end if;
  if p_batch ? 'lines' and jsonb_typeof(p_batch -> 'lines') <> 'array' then
    raise exception 'lines must be an array';
  end if;

  select id, status into v_batch, v_status from public.loot_batches
  where session_slug = trim(p_batch ->> 'session_slug');
  if v_batch is not null and v_status <> 'pending' then
    return v_batch;
  end if;
  if v_batch is null then
    insert into public.loot_batches (session_slug, session_date, title, squad_label, source_note)
    values (
      trim(p_batch ->> 'session_slug'),
      (p_batch ->> 'session_date')::date,
      coalesce(nullif(trim(p_batch ->> 'title'), ''), trim(p_batch ->> 'session_slug')),
      nullif(trim(p_batch ->> 'squad_label'), ''),
      nullif(trim(p_batch ->> 'source_note'), '')
    )
    returning id into v_batch;
  else
    update public.loot_batches set
      session_date = (p_batch ->> 'session_date')::date,
      title = coalesce(nullif(trim(p_batch ->> 'title'), ''), title),
      squad_label = nullif(trim(p_batch ->> 'squad_label'), ''),
      source_note = nullif(trim(p_batch ->> 'source_note'), '')
    where id = v_batch;
  end if;

  for v_line in select * from jsonb_array_elements(coalesce(p_batch -> 'lines', '[]'::jsonb))
  loop
    if jsonb_typeof(v_line) <> 'object' then
      raise exception 'Each loot line must be a JSON object';
    end if;
    v_key := nullif(trim(v_line ->> 'line_key'), '');
    if v_key is null then
      raise exception 'line_key is required';
    end if;
    if v_key = any (v_keys) then
      raise exception 'line_key values must be unique in a batch';
    end if;
    v_keys := array_append(v_keys, v_key);
    v_kind := v_line ->> 'kind';
    if v_kind not in ('item', 'coin') then
      raise exception 'kind must be item or coin';
    end if;
    if v_kind = 'item' and nullif(trim(v_line ->> 'item_name'), '') is null then
      raise exception 'item_name is required for an item line';
    end if;

    v_owner := coalesce(nullif(v_line ->> 'owner_type', ''), 'unassigned');
    if v_owner not in ('character', 'squad', 'company', 'unassigned') then
      raise exception 'Unknown owner';
    end if;
    v_character := case when nullif(trim(v_line ->> 'character_name'), '') is null then null
                        else public.loot_character_by_name(v_line ->> 'character_name') end;
    v_squad := case when nullif(trim(v_line ->> 'squad_name'), '') is null then null
                    else public.loot_squad_by_name(v_line ->> 'squad_name') end;
    if v_owner = 'character' and v_character is null then v_owner := 'unassigned'; end if;
    if v_owner = 'squad' and v_squad is null then v_owner := 'unassigned'; end if;

    v_image := nullif(trim(v_line ->> 'image_url'), '');
    v_beyond := nullif(trim(v_line ->> 'dndbeyond_url'), '');
    v_beyond_kind := nullif(trim(v_line ->> 'dndbeyond_kind'), '');
    perform public.loot_require_urls(v_image, v_beyond, v_beyond_kind);

    insert into public.loot_lines (
      batch_id, line_key, kind, item_name, quantity, coin_kind, cp, sp, ep, gp, pp,
      owner_type, character_id, squad_id, owner_label, source_quote, source_time, question,
      award_quote, award_time, acceptance_quote, acceptance_time,
      image_url, dndbeyond_url, dndbeyond_kind, decision
    ) values (
      v_batch,
      v_key,
      v_kind,
      nullif(trim(v_line ->> 'item_name'), ''),
      greatest(1, coalesce((v_line ->> 'quantity')::int, 1)),
      coalesce(nullif(v_line ->> 'coin_kind', ''), 'loot'),
      coalesce((v_line ->> 'cp')::int, 0),
      coalesce((v_line ->> 'sp')::int, 0),
      coalesce((v_line ->> 'ep')::int, 0),
      coalesce((v_line ->> 'gp')::int, 0),
      coalesce((v_line ->> 'pp')::int, 0),
      v_owner,
      case when v_owner = 'character' then v_character end,
      case when v_owner = 'squad' then v_squad when v_owner = 'character' then v_squad end,
      nullif(trim(v_line ->> 'owner_label'), ''),
      nullif(trim(v_line ->> 'source_quote'), ''),
      nullif(trim(v_line ->> 'source_time'), ''),
      nullif(trim(v_line ->> 'question'), ''),
      nullif(trim(v_line ->> 'award_quote'), ''),
      nullif(trim(v_line ->> 'award_time'), ''),
      nullif(trim(v_line ->> 'acceptance_quote'), ''),
      nullif(trim(v_line ->> 'acceptance_time'), ''),
      v_image,
      v_beyond,
      v_beyond_kind,
      case when v_line ->> 'decision' = 'skip' then 'skip' else 'include' end
    )
    on conflict (batch_id, line_key) do update set
      kind = excluded.kind,
      item_name = excluded.item_name,
      quantity = excluded.quantity,
      coin_kind = excluded.coin_kind,
      cp = excluded.cp,
      sp = excluded.sp,
      ep = excluded.ep,
      gp = excluded.gp,
      pp = excluded.pp,
      owner_type = excluded.owner_type,
      character_id = excluded.character_id,
      squad_id = excluded.squad_id,
      owner_label = excluded.owner_label,
      source_quote = excluded.source_quote,
      source_time = excluded.source_time,
      question = excluded.question,
      award_quote = excluded.award_quote,
      award_time = excluded.award_time,
      acceptance_quote = excluded.acceptance_quote,
      acceptance_time = excluded.acceptance_time,
      image_url = excluded.image_url,
      dndbeyond_url = excluded.dndbeyond_url,
      dndbeyond_kind = excluded.dndbeyond_kind,
      decision = excluded.decision,
      status = 'pending',
      applied_ref = null,
      ledger_row = null;
  end loop;

  delete from public.loot_lines
  where batch_id = v_batch
    and (cardinality(v_keys) = 0 or line_key <> all (v_keys));
  return v_batch;
end;
$$;

-- DM or admin stages a batch from the signed-in app.
create or replace function public.stage_loot_batch(p_batch jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.loot_may_review() then
    raise exception 'DM or admin role required';
  end if;
  return public.stage_loot_batch_internal(p_batch);
end;
$$;

-- Database operator stages a batch. Staging only. This never approves,
-- never writes inventory, and is not granted to anon or authenticated.
create or replace function public.operator_stage_loot_batch(p_batch jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.stage_loot_batch_internal(p_batch);
end;
$$;

drop function if exists public.set_loot_line(uuid, text, uuid, uuid, text);

create or replace function public.set_loot_line(
  p_line_id uuid,
  p_owner_type text,
  p_character_id uuid,
  p_squad_id uuid,
  p_decision text,
  p_award_quote text default null,
  p_award_time text default null,
  p_acceptance_quote text default null,
  p_acceptance_time text default null,
  p_image_url text default null,
  p_dndbeyond_url text default null,
  p_dndbeyond_kind text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_status text;
  v_image text;
  v_beyond text;
  v_beyond_kind text;
begin
  if not public.loot_may_review() then
    raise exception 'DM or admin role required';
  end if;
  select b.status into v_batch_status
  from public.loot_lines l join public.loot_batches b on b.id = l.batch_id
  where l.id = p_line_id;
  if v_batch_status is distinct from 'pending' then
    raise exception 'That session is already reviewed';
  end if;
  if p_owner_type not in ('character', 'squad', 'company', 'unassigned') then
    raise exception 'Unknown owner';
  end if;
  if p_decision not in ('include', 'skip') then
    raise exception 'Unknown decision';
  end if;
  if p_owner_type = 'character' and p_character_id is null then
    raise exception 'Pick the character';
  end if;
  if p_owner_type = 'squad' and p_squad_id is null then
    raise exception 'Pick the squad';
  end if;
  v_image := nullif(trim(p_image_url), '');
  v_beyond := nullif(trim(p_dndbeyond_url), '');
  v_beyond_kind := nullif(trim(p_dndbeyond_kind), '');
  perform public.loot_require_urls(v_image, v_beyond, v_beyond_kind);
  update public.loot_lines set
    owner_type = p_owner_type,
    character_id = case when p_owner_type = 'character' then p_character_id end,
    squad_id = case when p_owner_type = 'squad' then p_squad_id end,
    decision = p_decision,
    award_quote = nullif(trim(p_award_quote), ''),
    award_time = nullif(trim(p_award_time), ''),
    acceptance_quote = nullif(trim(p_acceptance_quote), ''),
    acceptance_time = nullif(trim(p_acceptance_time), ''),
    image_url = v_image,
    dndbeyond_url = v_beyond,
    dndbeyond_kind = v_beyond_kind
  where id = p_line_id;
end;
$$;

create or replace function public.set_loot_image_path(p_line_id uuid, p_image_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch_status text;
  v_path text;
begin
  if not public.loot_may_review() then
    raise exception 'DM or admin role required';
  end if;
  select b.status into v_batch_status
  from public.loot_lines l join public.loot_batches b on b.id = l.batch_id
  where l.id = p_line_id;
  if v_batch_status is distinct from 'pending' then
    raise exception 'That session is already reviewed';
  end if;
  v_path := nullif(trim(p_image_path), '');
  if v_path is not null and v_path !~ '^[0-9a-f-]{36}/image\.(webp|jpe?g|png)$' then
    raise exception 'Unknown image path';
  end if;
  update public.loot_lines set image_path = v_path where id = p_line_id;
end;
$$;

create or replace function public.loot_catalog_item(p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.content_items where lower(name) = lower(trim(p_name)) limit 1;
  if v_id is null then
    perform set_config('emc.loot_catalog', 'on', true);
    insert into public.content_items (name, source, attribution, payload)
    values (trim(p_name), 'homebrew', 'Added from a reviewed session loot list', '{"kind":"story"}'::jsonb)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- One approval for the whole session. Applies every included line to the app
-- inventory and coin logs, and stores the matching ledger row on each line.
-- Idempotent: a second call on an approved batch changes nothing.
create or replace function public.approve_loot_batch(p_batch_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch public.loot_batches%rowtype;
  v_line public.loot_lines%rowtype;
  v_ref uuid;
  v_item uuid;
  v_applied int := 0;
  v_note text;
  v_owner_name text;
  v_squad_name text;
  v_holder text;
  v_ledger jsonb;
begin
  if not public.loot_may_review() then
    raise exception 'DM or admin role required';
  end if;
  select * into v_batch from public.loot_batches where id = p_batch_id for update;
  if v_batch.id is null then
    raise exception 'No such session list';
  end if;
  if v_batch.status = 'approved' then
    return 0;
  end if;
  if v_batch.status <> 'pending' then
    raise exception 'That session list was dismissed';
  end if;
  if exists (
    select 1 from public.loot_lines
    where batch_id = p_batch_id and decision = 'include' and owner_type = 'unassigned'
  ) then
    raise exception 'Every included line needs an owner, or set it to skip';
  end if;

  for v_line in
    select * from public.loot_lines where batch_id = p_batch_id order by line_key for update
  loop
    if v_line.status = 'applied' then
      v_applied := v_applied + 1;
      continue;
    end if;
    if v_line.decision = 'skip' then
      update public.loot_lines set status = 'skipped' where id = v_line.id;
      continue;
    end if;
    v_note := concat_ws(' ', v_batch.title || '.', coalesce(v_line.source_time, ''));
    v_ref := null;

    if v_line.kind = 'item' then
      v_item := public.loot_catalog_item(v_line.item_name);
      if v_line.owner_type = 'character' then
        v_ref := public.grant_character_item(v_line.character_id, v_item, v_line.quantity, v_line.id::text);
      else
        v_ref := public.grant_holding(v_line.owner_type, v_line.squad_id, v_item, v_line.quantity, null);
        update public.character_items set ledger_item_id = v_line.id::text where id = v_ref;
      end if;
      update public.character_items set
        award_quote = v_line.award_quote,
        award_time = v_line.award_time,
        acceptance_quote = v_line.acceptance_quote,
        acceptance_time = v_line.acceptance_time,
        image_url = v_line.image_url,
        image_path = v_line.image_path,
        dndbeyond_url = v_line.dndbeyond_url,
        dndbeyond_kind = v_line.dndbeyond_kind
      where id = v_ref;
    elsif v_line.owner_type = 'character' then
      v_ref := public.record_coin_change(
        v_line.character_id, v_line.coin_kind,
        v_line.cp, v_line.sp, v_line.ep, v_line.gp, v_line.pp,
        v_note, v_line.id::text
      );
    else
      insert into public.coin_transactions (
        squad_id, purse, kind, cp, sp, ep, gp, pp, session_label, note, ledger_txn_id, created_by
      )
      values (
        case when v_line.owner_type = 'squad' then v_line.squad_id end,
        v_line.owner_type, v_line.coin_kind,
        v_line.cp, v_line.sp, v_line.ep, v_line.gp, v_line.pp,
        v_batch.session_slug, v_note, v_line.id::text, auth.uid()
      )
      returning id into v_ref;
    end if;

    select name into v_holder from public.characters where id = v_line.character_id;
    select name into v_squad_name from public.squads where id = coalesce(
      v_line.squad_id, (select squad_id from public.characters where id = v_line.character_id)
    );
    v_squad_name := case lower(coalesce(v_squad_name, ''))
      when 'ccc' then 'Cold Cut Crew'
      when 'rbm' then 'Red Bull Monster Squad'
      else v_squad_name end;
    v_owner_name := case v_line.owner_type
      when 'character' then v_holder
      when 'squad' then v_squad_name
      else 'Company' end;

    v_ledger := case when v_line.kind = 'item' then jsonb_build_object(
        'line_id', v_line.id,
        'batch_id', v_batch.id,
        'session_slug', v_batch.session_slug,
        'line_key', v_line.line_key,
        'tab', 'Inventory',
        'Owner', v_owner_name,
        'Item', v_line.item_name,
        'Qty', v_line.quantity,
        'Where gained', v_batch.title,
        'Date gained', v_batch.session_date,
        'Status', 'held',
        'Notes / source', concat_ws(' ', v_line.source_time, v_line.source_quote),
        'Owner type', v_line.owner_type,
        'Squad', v_squad_name,
        'Holder', case when v_line.owner_type = 'character' then v_holder end,
        'award_quote', v_line.award_quote,
        'award_time', v_line.award_time,
        'acceptance_quote', v_line.acceptance_quote,
        'acceptance_time', v_line.acceptance_time,
        'image_url', v_line.image_url,
        'image_path', v_line.image_path,
        'dndbeyond_url', v_line.dndbeyond_url,
        'dndbeyond_kind', v_line.dndbeyond_kind,
        'applied_ref', v_ref
      ) else jsonb_build_object(
        'line_id', v_line.id,
        'batch_id', v_batch.id,
        'session_slug', v_batch.session_slug,
        'line_key', v_line.line_key,
        'tab', 'Coin Ledger',
        'Date', v_batch.session_date,
        'Squad', v_squad_name,
        'Character or squad', case when v_line.owner_type = 'character' then v_holder else 'squad' end,
        'Purse', case when v_line.owner_type = 'character' then 'personal' else v_line.owner_type end,
        'Type', v_line.coin_kind,
        'cp', v_line.cp, 'sp', v_line.sp, 'ep', v_line.ep, 'gp', v_line.gp, 'pp', v_line.pp,
        'gp-equivalent', round((v_line.cp / 100.0 + v_line.sp / 10.0 + v_line.ep / 2.0 + v_line.gp + v_line.pp * 10)::numeric, 2),
        'Source / location', v_batch.title,
        'Notes', v_line.source_quote,
        'Source ref', v_line.source_time,
        'award_quote', v_line.award_quote,
        'award_time', v_line.award_time,
        'acceptance_quote', v_line.acceptance_quote,
        'acceptance_time', v_line.acceptance_time,
        'image_url', v_line.image_url,
        'image_path', v_line.image_path,
        'dndbeyond_url', v_line.dndbeyond_url,
        'dndbeyond_kind', v_line.dndbeyond_kind,
        'applied_ref', v_ref
      ) end;

    update public.loot_lines set
      status = 'applied',
      applied_ref = v_ref,
      ledger_row = v_ledger
    where id = v_line.id;
    v_applied := v_applied + 1;
  end loop;

  update public.loot_batches
  set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_batch_id;
  return v_applied;
end;
$$;

create or replace function public.dismiss_loot_batch(p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.loot_may_review() then
    raise exception 'DM or admin role required';
  end if;
  update public.loot_batches
  set status = 'dismissed', reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_batch_id and status = 'pending';
end;
$$;

revoke all on function public.loot_may_review() from public, anon;
grant execute on function public.loot_may_review() to authenticated;
revoke all on function public.loot_https_url(text) from public, anon, authenticated;
revoke all on function public.loot_dndbeyond_url(text) from public, anon, authenticated;
revoke all on function public.loot_require_urls(text, text, text) from public, anon, authenticated;
revoke all on function public.loot_character_by_name(text) from public, anon, authenticated;
revoke all on function public.loot_squad_by_name(text) from public, anon, authenticated;
revoke all on function public.loot_catalog_item(text) from public, anon, authenticated;
revoke all on function public.stage_loot_batch_internal(jsonb) from public, anon, authenticated;
revoke all on function public.operator_stage_loot_batch(jsonb) from public, anon, authenticated;
revoke all on function public.stage_loot_batch(jsonb) from public, anon;
revoke all on function public.set_loot_line(uuid, text, uuid, uuid, text, text, text, text, text, text, text, text) from public, anon;
revoke all on function public.set_loot_image_path(uuid, text) from public, anon;
revoke all on function public.approve_loot_batch(uuid) from public, anon;
revoke all on function public.dismiss_loot_batch(uuid) from public, anon;
grant execute on function public.stage_loot_batch(jsonb) to authenticated;
grant execute on function public.set_loot_line(uuid, text, uuid, uuid, text, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.set_loot_image_path(uuid, text) to authenticated;
grant execute on function public.approve_loot_batch(uuid) to authenticated;
grant execute on function public.dismiss_loot_batch(uuid) to authenticated;
grant execute on function public.operator_stage_loot_batch(jsonb) to postgres, service_role;

-- Private loot images. Skipped when the storage schema is not installed.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values (
    'loot-images',
    'loot-images',
    false,
    2097152,
    array['image/jpeg', 'image/png', 'image/webp']
  )
  on conflict (id) do update
  set public = false,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

  drop policy if exists loot_images_select on storage.objects;
  drop policy if exists loot_images_insert on storage.objects;
  drop policy if exists loot_images_update on storage.objects;
  drop policy if exists loot_images_delete on storage.objects;

  create policy loot_images_select on storage.objects
    for select to authenticated
    using (
      bucket_id = 'loot-images'
      and (
        public.loot_may_review()
        or exists (
          select 1 from public.character_items ci
          where ci.image_path = name
            and ci.character_id is not null
            and public.owns_character(ci.character_id)
        )
      )
    );

  create policy loot_images_insert on storage.objects
    for insert to authenticated
    with check (bucket_id = 'loot-images' and public.loot_may_review());

  create policy loot_images_update on storage.objects
    for update to authenticated
    using (bucket_id = 'loot-images' and public.loot_may_review())
    with check (bucket_id = 'loot-images' and public.loot_may_review());

  create policy loot_images_delete on storage.objects
    for delete to authenticated
    using (bucket_id = 'loot-images' and public.loot_may_review());
end $$;
