-- Minimum downtime balance before the spend form opens on its own.
-- Default 4 keeps the current table behavior. Staff can change it.

alter table public.inventory_settings
  add column if not exists downtime_min_try int not null default 4
  check (downtime_min_try between 1 and 5);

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
