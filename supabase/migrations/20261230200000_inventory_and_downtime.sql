-- Structured inventory, append-only coin and item logs, holdings, and downtime.
-- Additive. Existing play cards keep armor, weapons, gear notes, and coins.
-- Do not apply this file to a hosted database from CI.

alter table public.characters
  add column if not exists ledger_id text;

alter table public.squads
  add column if not exists ledger_id text;

create unique index if not exists characters_ledger_id_uidx
  on public.characters (ledger_id)
  where ledger_id is not null;

create unique index if not exists squads_ledger_id_uidx
  on public.squads (ledger_id)
  where ledger_id is not null;

alter table public.character_items
  alter column character_id drop not null;

alter table public.character_items
  drop constraint if exists character_items_character_id_item_id_key;

alter table public.character_items
  add column if not exists attuned boolean not null default false,
  add column if not exists container_id uuid references public.character_items (id) on delete set null,
  add column if not exists ledger_item_id text,
  add column if not exists status text not null default 'held',
  add column if not exists holder_character_id uuid references public.characters (id) on delete set null,
  add column if not exists owner_type text not null default 'character',
  add column if not exists owner_squad_id uuid references public.squads (id) on delete set null;

alter table public.character_items
  drop constraint if exists character_items_status_check,
  drop constraint if exists character_items_owner_type_check;

alter table public.character_items
  add constraint character_items_status_check
    check (status in ('held', 'used', 'sold', 'lost', 'unconfirmed')),
  add constraint character_items_owner_type_check
    check (owner_type in ('character', 'squad', 'company'));

create unique index if not exists character_items_ledger_item_id_uidx
  on public.character_items (ledger_item_id)
  where ledger_item_id is not null;

create index if not exists idx_character_items_holder
  on public.character_items (holder_character_id);

create index if not exists idx_character_items_owner_squad
  on public.character_items (owner_squad_id);

create table if not exists public.inventory_settings (
  id int primary key check (id = 1),
  player_coin_edits boolean not null default false,
  player_item_adds boolean not null default false,
  player_holdings_visible boolean not null default true,
  player_split_visible boolean not null default false,
  split_personal int not null default 40 check (split_personal between 0 and 100),
  split_squad int not null default 40 check (split_squad between 0 and 100),
  split_company int not null default 20 check (split_company between 0 and 100),
  downtime_per_session int not null default 1 check (downtime_per_session between 0 and 20),
  downtime_resolver text not null default 'staff' check (downtime_resolver in ('staff', 'player')),
  check (split_personal + split_squad + split_company = 100)
);

insert into public.inventory_settings (id) values (1)
on conflict (id) do nothing;

comment on table public.inventory_settings is
  'Staff switches for coin edits, item adds, holdings visibility, split visibility, and downtime earn rate.';

create table if not exists public.coin_transactions (
  id uuid primary key default gen_random_uuid(),
  ledger_txn_id text,
  character_id uuid references public.characters (id) on delete cascade,
  squad_id uuid references public.squads (id) on delete cascade,
  purse text not null check (purse in ('personal', 'squad', 'company')),
  kind text not null check (kind in ('reward', 'loot', 'sale', 'purchase', 'upkeep', 'downtime', 'training', 'crafting', 'transfer', 'adjustment')),
  cp int not null default 0,
  sp int not null default 0,
  ep int not null default 0,
  gp int not null default 0,
  pp int not null default 0,
  session_label text,
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  reverses_id uuid references public.coin_transactions (id)
);

create unique index if not exists coin_transactions_ledger_txn_id_uidx
  on public.coin_transactions (ledger_txn_id)
  where ledger_txn_id is not null;

create index if not exists idx_coin_transactions_character
  on public.coin_transactions (character_id, created_at desc);

create table if not exists public.inventory_events (
  id uuid primary key default gen_random_uuid(),
  character_item_id uuid references public.character_items (id) on delete set null,
  character_id uuid references public.characters (id) on delete cascade,
  kind text not null check (kind in ('grant', 'use', 'transfer', 'equip', 'attune', 'status', 'container', 'request')),
  detail jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_inventory_events_character
  on public.inventory_events (character_id, created_at desc);

create table if not exists public.inventory_requests (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  kind text not null check (kind in ('coin', 'item', 'transfer')),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied', 'withdrawn')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz
);

create index if not exists idx_inventory_requests_character
  on public.inventory_requests (character_id, created_at desc);

create table if not exists public.downtime_tiers (
  id text primary key,
  name text not null,
  successes_required int not null check (successes_required > 0),
  locked boolean not null default true
);

insert into public.downtime_tiers (id, name, successes_required, locked) values
  ('language_or_tool', 'Language or tool', 4, true),
  ('weapon_proficiency', 'One weapon proficiency', 6, true),
  ('martial_weapons', 'Martial weapons', 8, true),
  ('skill_proficiency', 'Skill proficiency', 8, true),
  ('armor_training', 'Armor training', 8, true)
on conflict (id) do nothing;

create table if not exists public.downtime_ledger (
  id uuid primary key default gen_random_uuid(),
  ledger_downtime_id text,
  character_id uuid not null references public.characters (id) on delete cascade,
  delta int not null,
  reason text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  reverses_id uuid references public.downtime_ledger (id)
);

create unique index if not exists downtime_ledger_id_uidx
  on public.downtime_ledger (ledger_downtime_id)
  where ledger_downtime_id is not null;

create table if not exists public.downtime_goals (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  tier_id text not null references public.downtime_tiers (id),
  title text not null,
  successes int not null default 0 check (successes >= 0),
  required int not null check (required > 0),
  status text not null default 'open' check (status in ('open', 'complete')),
  created_at timestamptz not null default now()
);

create table if not exists public.downtime_requests (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  goal_id uuid not null references public.downtime_goals (id) on delete cascade,
  stake int not null check (stake between 1 and 5),
  status text not null default 'pending' check (status in ('pending', 'withdrawn', 'resolved')),
  roll int check (roll between 1 and 20),
  succeeded boolean,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz
);

create or replace function public.reject_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_setting('emc.ledger_purge', true) = 'on' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;
  raise exception 'This log is append-only';
end;
$$;

drop trigger if exists coin_transactions_append_only on public.coin_transactions;
create trigger coin_transactions_append_only
  before update or delete on public.coin_transactions
  for each row execute function public.reject_append_only();

drop trigger if exists inventory_events_append_only on public.inventory_events;
create trigger inventory_events_append_only
  before update or delete on public.inventory_events
  for each row execute function public.reject_append_only();

drop trigger if exists downtime_ledger_append_only on public.downtime_ledger;
create trigger downtime_ledger_append_only
  before update or delete on public.downtime_ledger
  for each row execute function public.reject_append_only();

create or replace function public.play_coin(p_play jsonb, p_key text)
returns int
language plpgsql
immutable
as $$
declare
  v_raw text;
begin
  v_raw := p_play ->> p_key;
  if v_raw is null or v_raw !~ '^-?[0-9]+$' then
    return 0;
  end if;
  return greatest(0, least(99999, v_raw::int));
end;
$$;

create or replace function public.protect_play_coins()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_edits boolean;
  v_kit_grant boolean;
begin
  if tg_op <> 'UPDATE' or new.play is not distinct from old.play then
    return new;
  end if;
  if public.is_staff() or current_setting('emc.coin_write', true) = 'on' then
    return new;
  end if;
  select player_coin_edits into v_edits from public.inventory_settings where id = 1;
  if coalesce(v_edits, false) then
    return new;
  end if;
  v_kit_grant := coalesce((old.play ->> 'kitGoldGranted')::boolean, false) = false
    and coalesce((new.play ->> 'kitGoldGranted')::boolean, false) = true
    and public.play_coin(new.play, 'cp') = public.play_coin(old.play, 'cp')
    and public.play_coin(new.play, 'sp') = public.play_coin(old.play, 'sp')
    and public.play_coin(new.play, 'ep') = public.play_coin(old.play, 'ep')
    and public.play_coin(new.play, 'pp') = public.play_coin(old.play, 'pp')
    and public.play_coin(new.play, 'gp') - public.play_coin(old.play, 'gp') in (4, 11, 14, 50, 155);
  if v_kit_grant then
    return new;
  end if;
  if public.play_coin(new.play, 'cp') is distinct from public.play_coin(old.play, 'cp')
     or public.play_coin(new.play, 'sp') is distinct from public.play_coin(old.play, 'sp')
     or public.play_coin(new.play, 'ep') is distinct from public.play_coin(old.play, 'ep')
     or public.play_coin(new.play, 'gp') is distinct from public.play_coin(old.play, 'gp')
     or public.play_coin(new.play, 'pp') is distinct from public.play_coin(old.play, 'pp')
  then
    raise exception 'Coin amounts change through a logged staff entry or an approved request';
  end if;
  return new;
end;
$$;

drop trigger if exists characters_protect_play_coins on public.characters;
create trigger characters_protect_play_coins
  before update of play on public.characters
  for each row execute function public.protect_play_coins();

create or replace function public.log_kit_gold()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delta int;
begin
  if coalesce((old.play ->> 'kitGoldGranted')::boolean, false) then
    return new;
  end if;
  if coalesce((new.play ->> 'kitGoldGranted')::boolean, false) = false then
    return new;
  end if;
  v_delta := public.play_coin(new.play, 'gp') - public.play_coin(old.play, 'gp');
  if v_delta <= 0 then
    return new;
  end if;
  if exists (select 1 from public.coin_transactions where character_id = new.id and purse = 'personal') then
    insert into public.coin_transactions (character_id, purse, kind, gp, note, created_by)
    values (new.id, 'personal', 'adjustment', v_delta, 'Starting kit gold', auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists characters_log_kit_gold on public.characters;
create trigger characters_log_kit_gold
  after update of play on public.characters
  for each row execute function public.log_kit_gold();

create or replace function public.coin_balance(p_character_id uuid)
returns table (cp int, sp int, ep int, gp int, pp int)
language sql
stable
set search_path = public
as $$
  select
    coalesce(sum(cp), 0)::int,
    coalesce(sum(sp), 0)::int,
    coalesce(sum(ep), 0)::int,
    coalesce(sum(gp), 0)::int,
    coalesce(sum(pp), 0)::int
  from public.coin_transactions
  where character_id = p_character_id and purse = 'personal';
$$;

create or replace function public.adopt_legacy_coins(p_character_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_play jsonb;
  v_count int;
begin
  if not (public.owns_character(p_character_id) or public.is_staff()) then
    raise exception 'Not allowed';
  end if;
  select play into v_play from public.characters where id = p_character_id;
  select count(*) into v_count from public.coin_transactions where character_id = p_character_id and purse = 'personal';
  if v_count > 0 then
    return;
  end if;
  if public.play_coin(v_play, 'cp') = 0
     and public.play_coin(v_play, 'sp') = 0
     and public.play_coin(v_play, 'ep') = 0
     and public.play_coin(v_play, 'gp') = 0
     and public.play_coin(v_play, 'pp') = 0 then
    return;
  end if;
  insert into public.coin_transactions (character_id, purse, kind, cp, sp, ep, gp, pp, note, created_by)
  values (
    p_character_id,
    'personal',
    'adjustment',
    public.play_coin(v_play, 'cp'),
    public.play_coin(v_play, 'sp'),
    public.play_coin(v_play, 'ep'),
    public.play_coin(v_play, 'gp'),
    public.play_coin(v_play, 'pp'),
    'Opening balance from the table card',
    auth.uid()
  );
end;
$$;

create or replace function public.record_coin_change(
  p_character_id uuid,
  p_kind text,
  p_cp int,
  p_sp int,
  p_ep int,
  p_gp int,
  p_pp int,
  p_note text,
  p_ledger_txn_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_bal record;
  v_play jsonb;
begin
  if not public.is_staff() then
    raise exception 'Staff role required';
  end if;
  perform public.adopt_legacy_coins(p_character_id);
  insert into public.coin_transactions (character_id, purse, kind, cp, sp, ep, gp, pp, note, ledger_txn_id, created_by)
  values (p_character_id, 'personal', p_kind, p_cp, p_sp, p_ep, p_gp, p_pp, nullif(trim(p_note), ''), nullif(trim(p_ledger_txn_id), ''), auth.uid())
  returning id into v_id;
  select * into v_bal from public.coin_balance(p_character_id);
  if v_bal.cp < 0 or v_bal.sp < 0 or v_bal.ep < 0 or v_bal.gp < 0 or v_bal.pp < 0 then
    raise exception 'A purse cannot go below zero';
  end if;
  select play into v_play from public.characters where id = p_character_id;
  perform set_config('emc.coin_write', 'on', true);
  update public.characters
  set play = coalesce(v_play, '{}'::jsonb) || jsonb_build_object(
    'cp', v_bal.cp, 'sp', v_bal.sp, 'ep', v_bal.ep, 'gp', v_bal.gp, 'pp', v_bal.pp
  )
  where id = p_character_id;
  return v_id;
end;
$$;

create or replace function public.grant_character_item(
  p_character_id uuid,
  p_item_id uuid,
  p_quantity int,
  p_ledger_item_id text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_staff() then
    raise exception 'Staff role required';
  end if;
  if p_quantity < 1 then
    raise exception 'Quantity must be at least 1';
  end if;
  insert into public.character_items (character_id, item_id, quantity, equipped, holder_character_id, owner_type, status, ledger_item_id)
  values (p_character_id, p_item_id, p_quantity, false, p_character_id, 'character', 'held', nullif(trim(p_ledger_item_id), ''))
  returning id into v_id;
  insert into public.inventory_events (character_item_id, character_id, kind, detail, created_by)
  values (v_id, p_character_id, 'grant', jsonb_build_object('quantity', p_quantity), auth.uid());
  return v_id;
end;
$$;

create or replace function public.set_owned_item_equipped(p_row_id uuid, p_equipped boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.character_items%rowtype;
begin
  select * into v_row from public.character_items where id = p_row_id;
  if v_row.id is null or v_row.status <> 'held' then
    raise exception 'That item is not held';
  end if;
  if not (public.owns_character(v_row.character_id) or public.is_staff()) then
    raise exception 'Not allowed';
  end if;
  update public.character_items set equipped = p_equipped where id = p_row_id;
  insert into public.inventory_events (character_item_id, character_id, kind, detail, created_by)
  values (p_row_id, v_row.character_id, 'equip', jsonb_build_object('equipped', p_equipped), auth.uid());
end;
$$;

create or replace function public.set_owned_item_container(p_row_id uuid, p_container_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.character_items%rowtype;
  v_box public.character_items%rowtype;
begin
  select * into v_row from public.character_items where id = p_row_id;
  if v_row.id is null or not (public.owns_character(v_row.character_id) or public.is_staff()) then
    raise exception 'Not allowed';
  end if;
  if p_container_id is not null then
    select * into v_box from public.character_items where id = p_container_id;
    if v_box.character_id is distinct from v_row.character_id then
      raise exception 'That container is not on this sheet';
    end if;
  end if;
  update public.character_items set container_id = p_container_id where id = p_row_id;
  insert into public.inventory_events (character_item_id, character_id, kind, detail, created_by)
  values (p_row_id, v_row.character_id, 'container', jsonb_build_object('container_id', p_container_id), auth.uid());
end;
$$;

create or replace function public.set_owned_item_attuned(p_row_id uuid, p_attuned boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.character_items%rowtype;
  v_count int;
  v_needs boolean;
begin
  select * into v_row from public.character_items where id = p_row_id;
  if v_row.id is null or v_row.status <> 'held' or not (public.owns_character(v_row.character_id) or public.is_staff()) then
    raise exception 'Not allowed';
  end if;
  select coalesce((payload ->> 'requiresAttunement')::boolean, false) into v_needs
  from public.content_items where id = v_row.item_id;
  if p_attuned and not coalesce(v_needs, false) then
    raise exception 'That item does not use attunement';
  end if;
  if p_attuned then
    select count(*) into v_count
    from public.character_items
    where character_id = v_row.character_id and attuned and status = 'held' and id <> p_row_id;
    if v_count >= 3 then
      raise exception 'Attunement is limited to 3';
    end if;
  end if;
  update public.character_items set attuned = p_attuned where id = p_row_id;
  insert into public.inventory_events (character_item_id, character_id, kind, detail, created_by)
  values (p_row_id, v_row.character_id, 'attune', jsonb_build_object('attuned', p_attuned), auth.uid());
end;
$$;

create or replace function public.use_owned_consumable(p_row_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.character_items%rowtype;
  v_kind text;
begin
  select * into v_row from public.character_items where id = p_row_id;
  if v_row.id is null or v_row.status <> 'held' or v_row.quantity < 1 or not (public.owns_character(v_row.character_id) or public.is_staff()) then
    raise exception 'Not allowed';
  end if;
  select coalesce(payload ->> 'kind', 'mundane') into v_kind from public.content_items where id = v_row.item_id;
  if v_kind <> 'consumable' then
    raise exception 'Only a consumable can be marked used';
  end if;
  update public.character_items
  set quantity = quantity - 1,
      status = case when quantity - 1 <= 0 then 'used' else status end,
      equipped = case when quantity - 1 <= 0 then false else equipped end,
      attuned = case when quantity - 1 <= 0 then false else attuned end
  where id = p_row_id;
  insert into public.inventory_events (character_item_id, character_id, kind, detail, created_by)
  values (p_row_id, v_row.character_id, 'use', jsonb_build_object('quantity', v_row.quantity - 1), auth.uid());
end;
$$;

create or replace function public.add_catalog_item(p_character_id uuid, p_item_id uuid, p_quantity int)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_adds boolean;
  v_source text;
  v_kind text;
begin
  if not public.owns_character(p_character_id) then
    raise exception 'Not allowed';
  end if;
  select player_item_adds into v_adds from public.inventory_settings where id = 1;
  if not coalesce(v_adds, false) then
    raise exception 'Item adds wait for a staff grant or an approved request';
  end if;
  select source, coalesce(payload ->> 'kind', 'mundane') into v_source, v_kind
  from public.content_items where id = p_item_id;
  if v_source is distinct from 'srd-5.2' or v_kind = 'magic' then
    raise exception 'That item needs a staff grant';
  end if;
  return public.grant_character_item(p_character_id, p_item_id, greatest(1, p_quantity), null);
end;
$$;

create or replace function public.submit_inventory_request(p_character_id uuid, p_kind text, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.owns_character(p_character_id) then
    raise exception 'Not allowed';
  end if;
  if p_kind not in ('coin', 'item', 'transfer') then
    raise exception 'Unknown request';
  end if;
  insert into public.inventory_requests (character_id, kind, payload, created_by)
  values (p_character_id, p_kind, coalesce(p_payload, '{}'::jsonb), auth.uid())
  returning id into v_id;
  insert into public.inventory_events (character_id, kind, detail, created_by)
  values (p_character_id, 'request', jsonb_build_object('request_id', v_id, 'kind', p_kind), auth.uid());
  return v_id;
end;
$$;

create or replace function public.withdraw_inventory_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.inventory_requests%rowtype;
begin
  select * into v_row from public.inventory_requests where id = p_request_id;
  if v_row.id is null or v_row.status <> 'pending' or not public.owns_character(v_row.character_id) then
    raise exception 'Not allowed';
  end if;
  update public.inventory_requests
  set status = 'withdrawn', resolved_by = auth.uid(), resolved_at = now()
  where id = p_request_id;
end;
$$;

create or replace function public.resolve_inventory_request(p_request_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.inventory_requests%rowtype;
  v_item uuid;
begin
  if not public.is_staff() then
    raise exception 'Staff role required';
  end if;
  select * into v_row from public.inventory_requests where id = p_request_id;
  if v_row.id is null or v_row.status <> 'pending' then
    raise exception 'That request is not pending';
  end if;
  if p_approve and v_row.kind = 'coin' then
    perform public.record_coin_change(
      v_row.character_id,
      coalesce(v_row.payload ->> 'kind', 'adjustment'),
      coalesce((v_row.payload ->> 'cp')::int, 0),
      coalesce((v_row.payload ->> 'sp')::int, 0),
      coalesce((v_row.payload ->> 'ep')::int, 0),
      coalesce((v_row.payload ->> 'gp')::int, 0),
      coalesce((v_row.payload ->> 'pp')::int, 0),
      coalesce(v_row.payload ->> 'note', 'Approved coin request'),
      null
    );
  elsif p_approve and v_row.kind = 'item' then
    v_item := (v_row.payload ->> 'itemId')::uuid;
    perform public.grant_character_item(
      v_row.character_id,
      v_item,
      greatest(1, coalesce((v_row.payload ->> 'quantity')::int, 1)),
      null
    );
  end if;
  update public.inventory_requests
  set status = case when p_approve then 'approved' else 'denied' end,
      resolved_by = auth.uid(),
      resolved_at = now()
  where id = p_request_id;
end;
$$;

create or replace function public.save_inventory_settings(p_patch jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Staff role required';
  end if;
  update public.inventory_settings set
    player_coin_edits = coalesce((p_patch ->> 'player_coin_edits')::boolean, player_coin_edits),
    player_item_adds = coalesce((p_patch ->> 'player_item_adds')::boolean, player_item_adds),
    player_holdings_visible = coalesce((p_patch ->> 'player_holdings_visible')::boolean, player_holdings_visible),
    player_split_visible = coalesce((p_patch ->> 'player_split_visible')::boolean, player_split_visible),
    split_personal = coalesce((p_patch ->> 'split_personal')::int, split_personal),
    split_squad = coalesce((p_patch ->> 'split_squad')::int, split_squad),
    split_company = coalesce((p_patch ->> 'split_company')::int, split_company),
    downtime_per_session = coalesce((p_patch ->> 'downtime_per_session')::int, downtime_per_session),
    downtime_resolver = coalesce(p_patch ->> 'downtime_resolver', downtime_resolver)
  where id = 1;
end;
$$;

create or replace function public.downtime_balance(p_character_id uuid)
returns int
language sql
stable
set search_path = public
as $$
  select coalesce(sum(delta), 0)::int from public.downtime_ledger where character_id = p_character_id;
$$;

create or replace function public.grant_downtime(p_character_id uuid, p_amount int, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Staff role required';
  end if;
  if p_amount = 0 then
    raise exception 'Amount cannot be zero';
  end if;
  if public.downtime_balance(p_character_id) + p_amount < 0 then
    raise exception 'Downtime cannot go below zero';
  end if;
  insert into public.downtime_ledger (character_id, delta, reason, created_by)
  values (p_character_id, p_amount, coalesce(nullif(trim(p_reason), ''), 'Staff grant'), auth.uid());
end;
$$;

create or replace function public.open_downtime_goal(p_character_id uuid, p_tier_id text, p_title text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_required int;
  v_id uuid;
begin
  if not (public.owns_character(p_character_id) or public.is_staff()) then
    raise exception 'Not allowed';
  end if;
  select successes_required into v_required from public.downtime_tiers where id = p_tier_id and locked;
  if v_required is null then
    raise exception 'That downtime goal is not open';
  end if;
  insert into public.downtime_goals (character_id, tier_id, title, required)
  values (p_character_id, p_tier_id, left(trim(p_title), 80), v_required)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.submit_downtime_request(p_goal_id uuid, p_stake int)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_goal public.downtime_goals%rowtype;
  v_reserved int;
  v_id uuid;
begin
  select * into v_goal from public.downtime_goals where id = p_goal_id;
  if v_goal.id is null or v_goal.status <> 'open' or not public.owns_character(v_goal.character_id) then
    raise exception 'Not allowed';
  end if;
  if p_stake < 1 or p_stake > 5 then
    raise exception 'Stake must be from 1 to 5';
  end if;
  select coalesce(sum(stake), 0) into v_reserved
  from public.downtime_requests
  where character_id = v_goal.character_id and status = 'pending';
  if public.downtime_balance(v_goal.character_id) - v_reserved < p_stake then
    raise exception 'Not enough downtime left to stake';
  end if;
  insert into public.downtime_requests (character_id, goal_id, stake, created_by)
  values (v_goal.character_id, p_goal_id, p_stake, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.withdraw_downtime_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.downtime_requests%rowtype;
begin
  select * into v_row from public.downtime_requests where id = p_request_id;
  if v_row.id is null or v_row.status <> 'pending' or not public.owns_character(v_row.character_id) then
    raise exception 'Not allowed';
  end if;
  update public.downtime_requests
  set status = 'withdrawn', resolved_by = auth.uid(), resolved_at = now()
  where id = p_request_id;
end;
$$;

create or replace function public.resolve_downtime_request(p_request_id uuid, p_roll int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.downtime_requests%rowtype;
  v_goal public.downtime_goals%rowtype;
  v_resolver text;
  v_dc int;
  v_ok boolean;
begin
  select * into v_row from public.downtime_requests where id = p_request_id;
  if v_row.id is null or v_row.status <> 'pending' then
    raise exception 'That request is not pending';
  end if;
  select downtime_resolver into v_resolver from public.inventory_settings where id = 1;
  if not public.is_staff() and not (v_resolver = 'player' and public.owns_character(v_row.character_id)) then
    raise exception 'Staff role required';
  end if;
  if v_row.stake < 5 and (p_roll < 1 or p_roll > 20) then
    raise exception 'Record a plain d20';
  end if;
  v_dc := case v_row.stake
    when 1 then 20
    when 2 then 15
    when 3 then 10
    when 4 then 5
    else 0
  end;
  v_ok := v_row.stake = 5 or p_roll >= v_dc;
  insert into public.downtime_ledger (character_id, delta, reason, created_by)
  values (v_row.character_id, -v_row.stake, 'Stake spent', auth.uid());
  if v_ok then
    update public.downtime_goals
    set successes = successes + 1
    where id = v_row.goal_id;
  end if;
  select * into v_goal from public.downtime_goals where id = v_row.goal_id;
  update public.downtime_requests
  set status = 'resolved',
      roll = case when v_row.stake = 5 then null else p_roll end,
      succeeded = v_ok,
      resolved_by = auth.uid(),
      resolved_at = now()
  where id = p_request_id;
end;
$$;

create or replace function public.grant_holding(
  p_owner_type text,
  p_squad_id uuid,
  p_item_id uuid,
  p_quantity int,
  p_holder_character_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_staff() then
    raise exception 'Staff role required';
  end if;
  if p_owner_type not in ('squad', 'company') then
    raise exception 'Holdings are squad or Company';
  end if;
  insert into public.character_items (
    character_id, item_id, quantity, equipped, holder_character_id, owner_type, owner_squad_id, status
  ) values (
    p_holder_character_id, p_item_id, greatest(1, p_quantity), false, p_holder_character_id, p_owner_type,
    case when p_owner_type = 'squad' then p_squad_id else null end, 'held'
  )
  returning id into v_id;
  insert into public.inventory_events (character_item_id, character_id, kind, detail, created_by)
  values (v_id, p_holder_character_id, 'grant', jsonb_build_object('owner_type', p_owner_type, 'quantity', p_quantity), auth.uid());
  return v_id;
end;
$$;

create or replace function public.record_purse_change(
  p_purse text,
  p_squad_id uuid,
  p_kind text,
  p_gp int,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.is_staff() then
    raise exception 'Staff role required';
  end if;
  if p_purse not in ('squad', 'company') then
    raise exception 'Use the personal coin log for a character';
  end if;
  insert into public.coin_transactions (squad_id, purse, kind, gp, note, created_by)
  values (case when p_purse = 'squad' then p_squad_id else null end, p_purse, p_kind, p_gp, nullif(trim(p_note), ''), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.complete_downtime_goal(p_goal_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_goal public.downtime_goals%rowtype;
begin
  if not public.is_staff() then
    raise exception 'Staff role required';
  end if;
  select * into v_goal from public.downtime_goals where id = p_goal_id;
  if v_goal.id is null or v_goal.successes < v_goal.required then
    raise exception 'That goal is not finished';
  end if;
  update public.downtime_goals set status = 'complete' where id = p_goal_id;
end;
$$;

-- Opening balances keep current table-card coins. Play coins stay in place.
insert into public.coin_transactions (character_id, purse, kind, cp, sp, ep, gp, pp, note)
select
  c.id,
  'personal',
  'adjustment',
  public.play_coin(c.play, 'cp'),
  public.play_coin(c.play, 'sp'),
  public.play_coin(c.play, 'ep'),
  public.play_coin(c.play, 'gp'),
  public.play_coin(c.play, 'pp'),
  'Opening balance from the table card'
from public.characters c
where c.play is not null
  and (
    public.play_coin(c.play, 'cp')
    + public.play_coin(c.play, 'sp')
    + public.play_coin(c.play, 'ep')
    + public.play_coin(c.play, 'gp')
    + public.play_coin(c.play, 'pp')
  ) > 0
  and not exists (
    select 1 from public.coin_transactions t
    where t.character_id = c.id and t.purse = 'personal'
  );

select set_config('emc.seed', 'on', false);

insert into public.content_items (name, source, attribution, payload)
select v.name, 'srd-5.2', 'SRD 5.2', v.payload::jsonb
from (values
  ('Chain mail', '{"kind":"mundane","weight":55,"armorId":"chain_mail"}'),
  ('Leather armor', '{"kind":"mundane","weight":10,"armorId":"leather"}'),
  ('Shield', '{"kind":"mundane","weight":6,"shield":true}'),
  ('Greatsword', '{"kind":"mundane","weight":6,"weaponId":"greatsword"}'),
  ('Flail', '{"kind":"mundane","weight":2,"weaponId":"flail"}'),
  ('Javelin', '{"kind":"mundane","weight":2,"weaponId":"javelin"}'),
  ('Quarterstaff', '{"kind":"mundane","weight":4,"weaponId":"quarterstaff"}'),
  ('Scimitar', '{"kind":"mundane","weight":3,"weaponId":"scimitar"}'),
  ('Backpack', '{"kind":"mundane","weight":5,"container":true}'),
  ('Potion of healing', '{"kind":"consumable","weight":0.5}'),
  ('Torch', '{"kind":"mundane","weight":1}'),
  ('Rope', '{"kind":"mundane","weight":5}')
) as v(name, payload)
where not exists (
  select 1 from public.content_items i where lower(i.name) = lower(v.name)
);

select set_config('emc.seed', 'off', false);

alter table public.inventory_settings enable row level security;
alter table public.coin_transactions enable row level security;
alter table public.inventory_events enable row level security;
alter table public.inventory_requests enable row level security;
alter table public.downtime_tiers enable row level security;
alter table public.downtime_ledger enable row level security;
alter table public.downtime_goals enable row level security;
alter table public.downtime_requests enable row level security;

grant select on public.inventory_settings to authenticated;
grant select on public.coin_transactions to authenticated;
grant select on public.inventory_events to authenticated;
grant select on public.inventory_requests to authenticated;
grant select on public.downtime_tiers to authenticated;
grant select on public.downtime_ledger to authenticated;
grant select on public.downtime_goals to authenticated;
grant select on public.downtime_requests to authenticated;

create policy inventory_settings_select on public.inventory_settings
  for select to authenticated using (true);

create policy coin_transactions_select on public.coin_transactions
  for select to authenticated
  using (
    public.is_staff()
    or (character_id is not null and public.owns_character(character_id))
    or (
      purse in ('squad', 'company')
      and exists (
        select 1 from public.inventory_settings s
        where s.id = 1 and s.player_holdings_visible
      )
      and (
        purse = 'company'
        or exists (
          select 1 from public.characters c
          where c.user_id = auth.uid() and c.squad_id = coin_transactions.squad_id
        )
      )
    )
  );

create policy inventory_events_select on public.inventory_events
  for select to authenticated
  using (public.is_staff() or (character_id is not null and public.owns_character(character_id)));

create policy inventory_requests_select on public.inventory_requests
  for select to authenticated
  using (public.is_staff() or public.owns_character(character_id));

create policy downtime_tiers_select on public.downtime_tiers
  for select to authenticated using (locked);

create policy downtime_ledger_select on public.downtime_ledger
  for select to authenticated
  using (public.is_staff() or public.owns_character(character_id));

create policy downtime_goals_select on public.downtime_goals
  for select to authenticated
  using (public.is_staff() or public.owns_character(character_id));

create policy downtime_requests_select on public.downtime_requests
  for select to authenticated
  using (public.is_staff() or public.owns_character(character_id));

drop policy if exists character_items_select on public.character_items;
create policy character_items_select on public.character_items
  for select to authenticated
  using (
    public.is_staff()
    or (character_id is not null and public.owns_character(character_id))
    or (holder_character_id is not null and public.owns_character(holder_character_id))
    or (
      owner_type in ('squad', 'company')
      and exists (select 1 from public.inventory_settings s where s.id = 1 and s.player_holdings_visible)
      and (
        owner_type = 'company'
        or exists (
          select 1 from public.characters c
          where c.user_id = auth.uid() and c.squad_id = character_items.owner_squad_id
        )
      )
    )
  );

revoke all on function public.adopt_legacy_coins(uuid) from public, anon;
revoke all on function public.record_coin_change(uuid, text, int, int, int, int, int, text, text) from public, anon;
revoke all on function public.grant_character_item(uuid, uuid, int, text) from public, anon;
revoke all on function public.set_owned_item_equipped(uuid, boolean) from public, anon;
revoke all on function public.set_owned_item_container(uuid, uuid) from public, anon;
revoke all on function public.set_owned_item_attuned(uuid, boolean) from public, anon;
revoke all on function public.use_owned_consumable(uuid) from public, anon;
revoke all on function public.add_catalog_item(uuid, uuid, int) from public, anon;
revoke all on function public.submit_inventory_request(uuid, text, jsonb) from public, anon;
revoke all on function public.withdraw_inventory_request(uuid) from public, anon;
revoke all on function public.resolve_inventory_request(uuid, boolean) from public, anon;
revoke all on function public.save_inventory_settings(jsonb) from public, anon;
revoke all on function public.grant_downtime(uuid, int, text) from public, anon;
revoke all on function public.open_downtime_goal(uuid, text, text) from public, anon;
revoke all on function public.submit_downtime_request(uuid, int) from public, anon;
revoke all on function public.withdraw_downtime_request(uuid) from public, anon;
revoke all on function public.resolve_downtime_request(uuid, int) from public, anon;
revoke all on function public.complete_downtime_goal(uuid) from public, anon;

grant execute on function public.adopt_legacy_coins(uuid) to authenticated;
grant execute on function public.record_coin_change(uuid, text, int, int, int, int, int, text, text) to authenticated;
grant execute on function public.grant_character_item(uuid, uuid, int, text) to authenticated;
grant execute on function public.set_owned_item_equipped(uuid, boolean) to authenticated;
grant execute on function public.set_owned_item_container(uuid, uuid) to authenticated;
grant execute on function public.set_owned_item_attuned(uuid, boolean) to authenticated;
grant execute on function public.use_owned_consumable(uuid) to authenticated;
grant execute on function public.add_catalog_item(uuid, uuid, int) to authenticated;
grant execute on function public.submit_inventory_request(uuid, text, jsonb) to authenticated;
grant execute on function public.withdraw_inventory_request(uuid) to authenticated;
grant execute on function public.resolve_inventory_request(uuid, boolean) to authenticated;
grant execute on function public.save_inventory_settings(jsonb) to authenticated;
grant execute on function public.grant_downtime(uuid, int, text) to authenticated;
grant execute on function public.open_downtime_goal(uuid, text, text) to authenticated;
grant execute on function public.submit_downtime_request(uuid, int) to authenticated;
grant execute on function public.withdraw_downtime_request(uuid) to authenticated;
grant execute on function public.resolve_downtime_request(uuid, int) to authenticated;
grant execute on function public.complete_downtime_goal(uuid) to authenticated;
grant execute on function public.grant_holding(text, uuid, uuid, int, uuid) to authenticated;
grant execute on function public.record_purse_change(text, uuid, text, int, text) to authenticated;
revoke all on function public.grant_holding(text, uuid, uuid, int, uuid) from public, anon;
revoke all on function public.record_purse_change(text, uuid, text, int, text) from public, anon;
grant execute on function public.coin_balance(uuid) to authenticated;
grant execute on function public.downtime_balance(uuid) to authenticated;

-- add_catalog_item calls grant_character_item, which requires staff.
-- Replace that path so a player add writes the row without the staff check.
create or replace function public.add_catalog_item(p_character_id uuid, p_item_id uuid, p_quantity int)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_adds boolean;
  v_source text;
  v_kind text;
  v_id uuid;
begin
  if not public.owns_character(p_character_id) then
    raise exception 'Not allowed';
  end if;
  select player_item_adds into v_adds from public.inventory_settings where id = 1;
  if not coalesce(v_adds, false) then
    raise exception 'Item adds wait for a staff grant or an approved request';
  end if;
  select source, coalesce(payload ->> 'kind', 'mundane') into v_source, v_kind
  from public.content_items where id = p_item_id;
  if v_source is distinct from 'srd-5.2' or v_kind = 'magic' then
    raise exception 'That item needs a staff grant';
  end if;
  insert into public.character_items (character_id, item_id, quantity, equipped, holder_character_id, owner_type, status)
  values (p_character_id, p_item_id, greatest(1, p_quantity), false, p_character_id, 'character', 'held')
  returning id into v_id;
  insert into public.inventory_events (character_item_id, character_id, kind, detail, created_by)
  values (v_id, p_character_id, 'grant', jsonb_build_object('quantity', greatest(1, p_quantity), 'via', 'player'), auth.uid());
  return v_id;
end;
$$;

revoke all on function public.add_catalog_item(uuid, uuid, int) from public, anon;
grant execute on function public.add_catalog_item(uuid, uuid, int) to authenticated;
