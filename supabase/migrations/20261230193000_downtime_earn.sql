-- Downtime awards from session attendance and mental or social goal logs.
-- Independent of Growth eligibility, Growth caps, and the build total.
-- Additive. Do not apply this file to a hosted database from CI.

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
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'This log is append-only';
end;
$$;

alter table public.inventory_settings
  add column if not exists downtime_per_log int not null default 1 check (downtime_per_log between 0 and 20),
  add column if not exists downtime_log_week_cap int not null default 2 check (downtime_log_week_cap between 0 and 20);

alter table public.downtime_ledger
  add column if not exists source_kind text,
  add column if not exists source_id uuid,
  add column if not exists week_start date;

alter table public.downtime_ledger
  drop constraint if exists downtime_ledger_source_kind_check;

alter table public.downtime_ledger
  add constraint downtime_ledger_source_kind_check
    check (source_kind is null or source_kind in ('attendance', 'goal', 'stake', 'staff'));

create unique index if not exists downtime_ledger_source_uidx
  on public.downtime_ledger (source_kind, source_id)
  where source_id is not null and source_kind in ('attendance', 'goal');

create index if not exists idx_downtime_ledger_week
  on public.downtime_ledger (character_id, week_start)
  where source_kind = 'goal';

create or replace function public.downtime_log_qualifies(p_log_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.goal_logs gl
    join public.goals g on g.id = gl.goal_id
    where gl.id = p_log_id
      and g.category in ('intelligence', 'wisdom', 'charisma')
      and gl.completed_on >= date '2027-01-01'
      and gl.status is distinct from 'pending'
      and (
        g.category = 'charisma'
        or not coalesce((select mental_goal_cmart from public.scoring_config where id = 1), true)
        or (g.cmart_clear and g.cmart_measurable and g.cmart_attainable and g.cmart_relevant and g.cmart_timed)
      )
  );
$$;

create or replace function public.sync_downtime_awards(p_character_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session int;
  v_per_log int;
  v_cap int;
  v_row record;
  v_week date;
  v_used int;
begin
  if current_setting('emc.downtime_sync', true) is distinct from 'on'
     and not (public.owns_character(p_character_id) or public.is_staff()) then
    raise exception 'Not allowed';
  end if;

  select downtime_per_session, downtime_per_log, downtime_log_week_cap
    into v_session, v_per_log, v_cap
  from public.inventory_settings
  where id = 1;

  if coalesce(v_session, 0) > 0 then
    insert into public.downtime_ledger (character_id, delta, reason, source_kind, source_id, week_start, created_by)
    select
      a.character_id,
      v_session,
      'Session attended',
      'attendance',
      a.id,
      public.activity_monday(s.session_date),
      auth.uid()
    from public.session_attendance a
    join public.sessions s on s.id = a.session_id
    where a.character_id = p_character_id
      and s.session_date >= date '2027-01-01'
      and a.award_status is distinct from 'pending'
      and not exists (
        select 1 from public.downtime_ledger d
        where d.source_kind = 'attendance' and d.source_id = a.id
      );
  end if;

  if coalesce(v_per_log, 0) > 0 and coalesce(v_cap, 0) > 0 then
    for v_row in
      select gl.id, gl.completed_on
      from public.goal_logs gl
      join public.goals g on g.id = gl.goal_id
      where gl.character_id = p_character_id
        and public.downtime_log_qualifies(gl.id)
        and g.category in ('intelligence', 'wisdom', 'charisma')
      order by gl.completed_on, gl.id
    loop
      if exists (
        select 1 from public.downtime_ledger d
        where d.source_kind = 'goal' and d.source_id = v_row.id
      ) then
        continue;
      end if;
      v_week := public.activity_monday(v_row.completed_on);
      select count(*) into v_used
      from public.downtime_ledger
      where character_id = p_character_id
        and source_kind = 'goal'
        and week_start = v_week;
      if v_used >= v_cap then
        continue;
      end if;
      insert into public.downtime_ledger (character_id, delta, reason, source_kind, source_id, week_start, created_by)
      values (p_character_id, v_per_log, 'Qualifying goal log', 'goal', v_row.id, v_week, auth.uid());
    end loop;
  end if;
end;
$$;

create or replace function public.downtime_after_goal_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('emc.downtime_sync', 'on', true);
  perform public.sync_downtime_awards(new.character_id);
  perform set_config('emc.downtime_sync', 'off', true);
  return new;
end;
$$;

create or replace function public.downtime_after_attendance()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('emc.downtime_sync', 'on', true);
  perform public.sync_downtime_awards(new.character_id);
  perform set_config('emc.downtime_sync', 'off', true);
  return new;
end;
$$;

drop trigger if exists goal_logs_downtime_award on public.goal_logs;
create trigger goal_logs_downtime_award
  after insert or update of status, completed_on on public.goal_logs
  for each row execute function public.downtime_after_goal_log();

drop trigger if exists session_attendance_downtime_award on public.session_attendance;
create trigger session_attendance_downtime_award
  after insert or update of award_status on public.session_attendance
  for each row execute function public.downtime_after_attendance();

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
    downtime_resolver = coalesce(p_patch ->> 'downtime_resolver', downtime_resolver)
  where id = 1;
end;
$$;

-- Catch up logs already stored. Growth rows are not read or changed.
do $$
declare
  v_character uuid;
begin
  perform set_config('emc.downtime_sync', 'on', true);
  for v_character in select id from public.characters loop
    perform public.sync_downtime_awards(v_character);
  end loop;
  perform set_config('emc.downtime_sync', 'off', true);
end $$;

revoke all on function public.downtime_log_qualifies(uuid) from public, anon;
revoke all on function public.sync_downtime_awards(uuid) from public, anon;
grant execute on function public.sync_downtime_awards(uuid) to authenticated;
