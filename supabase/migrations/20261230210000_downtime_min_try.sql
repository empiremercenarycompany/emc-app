-- Smallest downtime spend for one try. Default 2.
-- The sheet still waits until 4 available points before the try form opens on its own.

alter table public.inventory_settings
  add column if not exists downtime_min_try int not null default 2
  check (downtime_min_try between 1 and 5);

alter table public.inventory_settings
  alter column downtime_min_try set default 2;

update public.inventory_settings
set downtime_min_try = 2
where id = 1 and downtime_min_try = 4;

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
    downtime_per_log = coalesce((p_patch ->> 'downtime_per_log')::int, downtime_per_log),
    downtime_log_week_cap = coalesce((p_patch ->> 'downtime_log_week_cap')::int, downtime_log_week_cap),
    downtime_min_try = coalesce((p_patch ->> 'downtime_min_try')::int, downtime_min_try),
    downtime_resolver = coalesce(p_patch ->> 'downtime_resolver', downtime_resolver)
  where id = 1;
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
  v_min int;
  v_id uuid;
begin
  select * into v_goal from public.downtime_goals where id = p_goal_id;
  if v_goal.id is null or v_goal.status <> 'open' or not public.owns_character(v_goal.character_id) then
    raise exception 'Not allowed';
  end if;
  select downtime_min_try into v_min from public.inventory_settings where id = 1;
  v_min := coalesce(v_min, 2);
  if p_stake < v_min or p_stake > 5 then
    raise exception 'Stake must be from % to 5', v_min;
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
