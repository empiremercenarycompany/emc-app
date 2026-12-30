-- 20261230220000_site_seat_holds.sql
-- NOT APPLIED. Review, then apply by hand only with John's approval (database migration).
-- Named 220000 because 20261230210000 is already used by open PR #81.
--
-- Temporary seat holds for the public squad signup flow on empiremercenarycompany.com:
--   landing page -> squad picker -> temporary hold -> pay to lock in, or join the waitlist.
--
-- What this migration does:
--   1. Creates public.site_seat_holds (no direct access for anon/authenticated).
--   2. Creates public.site_seat_hold_limits (per-IP and per-email rate limits).
--   3. Creates public.site_seat_hold_runtime for the site-to-app write secret.
--      Hold RPCs are callable by anon only when that secret matches. The website
--      never receives a service role key. Convert and expire check the existing
--      billing write secret and stay webhook-only.
--   4. Replaces public.saturday_availability(), public.saturday_slot_open_raw(),
--      public.saturday_table_board(), and public.saturday_pending_seats() so that:
--        a. characters owned by an "officer placeholder" profile do not take a seat
--           (they are stand-in sheets, not players). Unclaimed "player placeholder"
--           sheets DO take a seat, because a real player is expected to claim them.
--        b. active, unexpired site holds take seats.
--        c. holds that were paid (converted) take seats until the webhook records the payment
--           in site_checkout_records, so a seat is never counted twice or dropped in between.
--        d. archived characters do not take a seat.
--      Everything else in those functions is the live definition, unchanged.
--
-- Hold lifecycle:
--   active -> converted      payment completed while the hold was active
--   active -> expired        expires_at passed (lazy, on the next call)
--   active -> released       player released it, switched tables, or joined the waitlist
--   expired/released -> converted        payment completed late AND the seat is still free
--   expired/released -> paid_unseated    payment completed late AND the seat is gone
--   converted -> released    checkout session expired without payment (async payment failed)
--
-- Payment after a hold expired: the webhook calls convert_site_seat_hold(). Under the same
-- per-table advisory lock used by reservations, it re-checks the seat. If the seat is still
-- free the hold becomes 'converted' (result 'honored_late'). If not, it becomes
-- 'paid_unseated' (result 'paid_unseated') and staff follow up: offer another table or refund.
-- The payment itself is never rejected by this function.
--
-- Stripe session expiry vs hold expiry:
--   The site sets the Checkout Session expires_at to the hold expiry, but never less than
--   30 minutes (Stripe minimum) and never more than 24 hours (Stripe maximum). It refuses to
--   start checkout when less than 31 minutes remain on the hold. So a session can outlive a
--   short hold by at most about 30 minutes; a payment in that window is handled by the
--   late-payment rule above. If a session expires unpaid, the hold simply expires on time.
--
-- After apply, set the site hold secret to the same value as EMC_SITE_SEAT_HOLD_SECRET:
--   update public.site_seat_hold_runtime set write_secret = '<EMC_SITE_SEAT_HOLD_SECRET>' where id;

-- ============================================================
-- 1. Tables
-- ============================================================

create table if not exists public.site_seat_holds (
  id uuid primary key default gen_random_uuid(),
  hold_token text not null unique,
  email text not null,
  name text not null,
  timeslot_id text not null references public.session_timeslots(id),
  starts_on date not null,
  party_size int not null default 1 check (party_size in (1, 2)),
  plan text not null check (plan in ('emc_monthly', 'emc_gym_monthly')),
  status text not null default 'active'
    check (status in ('active', 'converted', 'released', 'expired', 'paid_unseated')),
  expires_at timestamptz not null,
  signup_src text,
  source_ip_hash text,
  checkout_session_id text,
  checkout_expires_at timestamptz,
  signup_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists site_seat_holds_one_active_per_email
  on public.site_seat_holds (email) where status = 'active';
create index if not exists site_seat_holds_table_status
  on public.site_seat_holds (timeslot_id, starts_on, status);
create index if not exists site_seat_holds_ip_created
  on public.site_seat_holds (source_ip_hash, created_at);
create index if not exists site_seat_holds_email_created
  on public.site_seat_holds (email, created_at);
create index if not exists site_seat_holds_checkout_session
  on public.site_seat_holds (checkout_session_id);

alter table public.site_seat_holds enable row level security;
create policy site_seat_holds_none on public.site_seat_holds
  for select to authenticated
  using (false);
revoke all on public.site_seat_holds from public, anon, authenticated;
grant select, insert, update, delete on public.site_seat_holds to service_role;

-- Tunable limits. Staff can change the numbers without a code change.
create table if not exists public.site_seat_hold_limits (
  id boolean primary key default true check (id),
  max_holds_per_ip_per_hour int not null default 6,
  max_holds_per_email_per_day int not null default 4,
  max_active_holds_per_ip int not null default 3
);
insert into public.site_seat_hold_limits (id) values (true) on conflict (id) do nothing;
alter table public.site_seat_hold_limits enable row level security;
create policy site_seat_hold_limits_none on public.site_seat_hold_limits
  for select to authenticated
  using (false);
revoke all on public.site_seat_hold_limits from public, anon, authenticated;
grant select, insert, update, delete on public.site_seat_hold_limits to service_role;

create table if not exists public.site_seat_hold_runtime (
  id boolean primary key default true check (id),
  write_secret text
);
insert into public.site_seat_hold_runtime (id, write_secret) values (true, null)
on conflict (id) do nothing;
alter table public.site_seat_hold_runtime enable row level security;
create policy site_seat_hold_runtime_none on public.site_seat_hold_runtime
  for select to authenticated
  using (false);
revoke all on public.site_seat_hold_runtime from public, anon, authenticated, service_role;

comment on table public.site_seat_hold_runtime is
  'The site-to-app hold write secret. It must equal EMC_SITE_SEAT_HOLD_SECRET. No API role can read this table.';

-- ============================================================
-- 2. Secret checks
-- ============================================================

create or replace function public.site_seat_hold_secret_ok(p_secret text)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_expected text;
begin
  select btrim(write_secret) into v_expected from public.site_seat_hold_runtime where id;
  if v_expected is null or length(v_expected) < 16 then
    return false;
  end if;
  return btrim(coalesce(p_secret, '')) = v_expected;
end;
$$;

create or replace function public.site_seat_hold_billing_secret_ok(p_secret text)
returns boolean
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_expected text;
begin
  select btrim(write_secret) into v_expected from public.billing_runtime where id = 1;
  if v_expected is null or length(v_expected) < 16 then
    return false;
  end if;
  return btrim(coalesce(p_secret, '')) = v_expected;
end;
$$;

revoke all on function public.site_seat_hold_secret_ok(text) from public, anon, authenticated;
revoke all on function public.site_seat_hold_billing_secret_ok(text) from public, anon, authenticated;

create or replace function public.site_seat_hold_public_json(p_row public.site_seat_holds)
returns jsonb
language sql
immutable
set search_path to 'public'
as $$
  select jsonb_build_object(
    'id', p_row.id,
    'hold_token', p_row.hold_token,
    'email', p_row.email,
    'name', p_row.name,
    'timeslot_id', p_row.timeslot_id,
    'starts_on', p_row.starts_on,
    'party_size', p_row.party_size,
    'plan', p_row.plan,
    'status', p_row.status,
    'expires_at', p_row.expires_at,
    'signup_src', p_row.signup_src,
    'checkout_session_id', p_row.checkout_session_id,
    'checkout_expires_at', p_row.checkout_expires_at,
    'signup_id', p_row.signup_id
  );
$$;

revoke all on function public.site_seat_hold_public_json(public.site_seat_holds) from public, anon, authenticated;

-- ============================================================
-- 3. Seat counting
-- ============================================================

create or replace function public.saturday_availability()
returns table(timeslot_id text, starts_on date, open integer, "full" boolean)
language sql
stable
security definer
set search_path to 'public'
as $$
  with slots as (
    select * from (values
      ('morning'::text, date '2027-01-02'),
      ('afternoon', date '2027-01-02'),
      ('evening', date '2027-01-02'),
      ('morning', date '2027-01-09'),
      ('afternoon', date '2027-01-09'),
      ('evening', date '2027-01-09')
    ) as t(timeslot_id, starts_on)
  ),
  placed as (
    select s.timeslot_id, s.starts_on, count(c.id)::int as n
    from public.squads s
    left join public.characters c on c.squad_id = s.id
      and c.archived_at is null
      and not exists (
        select 1 from public.placeholder_profiles pp
        where pp.profile_id = c.user_id and pp.note = 'officer placeholder'
      )
    where s.timeslot_id in ('morning', 'afternoon', 'evening')
      and s.starts_on in (date '2027-01-02', date '2027-01-09')
    group by s.timeslot_id, s.starts_on
  ),
  pending as (
    select
      case when i.held_choice = 'second' then i.second_timeslot_id else i.timeslot_id end as timeslot_id,
      case when i.held_choice = 'second' then i.second_starts_on else i.table_starts_on end as starts_on,
      sum(case when coalesce(i.with_friend, false) then 2 else 1 end)::int as n
    from public.player_intake i
    where i.table_request = 'seat'
      and coalesce(i.teen_waitlist, false) = false
      and case when i.held_choice = 'second' then i.second_timeslot_id else i.timeslot_id end is not null
    group by 1, 2
  ),
  paid as (
    select
      split_part(sold.slot, ':', 1) as timeslot_id,
      split_part(sold.slot, ':', 2)::date as starts_on,
      sum(sold.seats)::int as n
    from (
      select
        regexp_replace(
          case
            when coalesce(r.metadata->>'checkout_slot', '') = 'second' then coalesce(r.metadata->>'preferred_slot_2', '')
            else coalesce(nullif(r.metadata->>'seat_slot', ''), r.metadata->>'preferred_slot', '')
          end,
          '^daytime:',
          'afternoon:'
        ) as slot,
        case
          when coalesce(r.metadata->>'joining_with_friend', '') in ('true', 't', 'yes', '1') then 2
          else 1
        end as seats
      from public.site_checkout_records r
      where r.status = 'paid'
        and not exists (
          select 1
          from public.profiles p
          join public.player_intake i on i.user_id = p.id
          where lower(p.email) = r.email
            and i.table_request = 'seat'
        )
    ) sold
    where sold.slot ~ '^(morning|afternoon|evening):2027-01-0[29]$'
    group by 1, 2
  ),
  site_holds as (
    select h.timeslot_id, h.starts_on, sum(h.party_size)::int as n
    from public.site_seat_holds h
    where (
        (h.status = 'active' and h.expires_at > now())
        or (
          h.status = 'converted'
          and not exists (
            select 1 from public.site_checkout_records r
            where r.status = 'paid'
              and (r.checkout_session_id = h.checkout_session_id or lower(r.email) = h.email)
          )
        )
      )
      and not exists (
        select 1
        from public.profiles p
        join public.player_intake i on i.user_id = p.id
        where lower(p.email) = h.email
          and i.table_request = 'seat'
      )
    group by h.timeslot_id, h.starts_on
  )
  select
    slots.timeslot_id,
    slots.starts_on,
    greatest(0, 6 - coalesce(placed.n, 0) - coalesce(pending.n, 0) - coalesce(paid.n, 0) - coalesce(site_holds.n, 0))::int as open,
    (coalesce(placed.n, 0) + coalesce(pending.n, 0) + coalesce(paid.n, 0) + coalesce(site_holds.n, 0)) >= 6 as "full"
  from slots
  left join placed on placed.timeslot_id = slots.timeslot_id and placed.starts_on = slots.starts_on
  left join pending on pending.timeslot_id = slots.timeslot_id and pending.starts_on = slots.starts_on
  left join paid on paid.timeslot_id = slots.timeslot_id and paid.starts_on = slots.starts_on
  left join site_holds on site_holds.timeslot_id = slots.timeslot_id and site_holds.starts_on = slots.starts_on;
$$;

create or replace function public.saturday_slot_open_raw(p_slot text, p_exclude uuid default null::uuid)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $$
  select 6 - coalesce((
    select count(*)::int from public.characters c
    join public.squads s on s.id = c.squad_id
    where s.timeslot_id = split_part(p_slot, ':', 1)
      and s.starts_on = split_part(p_slot, ':', 2)::date
      and c.archived_at is null
      and not exists (
        select 1 from public.placeholder_profiles pp
        where pp.profile_id = c.user_id and pp.note = 'officer placeholder'
      )
      and (p_exclude is null or c.user_id is distinct from p_exclude)
  ), 0) - coalesce((
    select coalesce(sum(case when coalesce(i.with_friend, false) then 2 else 1 end), 0)::int from public.player_intake i
    where i.table_request = 'seat'
      and coalesce(i.teen_waitlist, false) = false
      and (p_exclude is null or i.user_id is distinct from p_exclude)
      and (
        (coalesce(i.held_choice, 'first') <> 'second' and i.timeslot_id = split_part(p_slot, ':', 1) and i.table_starts_on = split_part(p_slot, ':', 2)::date)
        or (i.held_choice = 'second' and i.second_timeslot_id = split_part(p_slot, ':', 1) and i.second_starts_on = split_part(p_slot, ':', 2)::date)
      )
  ), 0) - coalesce((
    select coalesce(sum(case
      when coalesce(r.metadata->>'joining_with_friend', '') in ('true', 't', 'yes', '1') then 2
      else 1
    end), 0)::int from public.site_checkout_records r
    where r.status = 'paid'
      and regexp_replace(
        case
          when coalesce(r.metadata->>'checkout_slot', '') = 'second' then coalesce(r.metadata->>'preferred_slot_2', '')
          else coalesce(nullif(r.metadata->>'seat_slot', ''), r.metadata->>'preferred_slot', '')
        end,
        '^daytime:',
        'afternoon:'
      ) = p_slot
      and not exists (
        select 1 from public.profiles p
        join public.player_intake i on i.user_id = p.id
        where lower(p.email) = r.email and i.table_request = 'seat'
      )
      and (p_exclude is null or not exists (
        select 1 from public.profiles p where p.id = p_exclude and lower(p.email) = r.email
      ))
  ), 0) - coalesce((
    select coalesce(sum(h.party_size), 0)::int
    from public.site_seat_holds h
    where h.timeslot_id = split_part(p_slot, ':', 1)
      and h.starts_on = split_part(p_slot, ':', 2)::date
      and (
        (h.status = 'active' and h.expires_at > now())
        or (
          h.status = 'converted'
          and not exists (
            select 1 from public.site_checkout_records r
            where r.status = 'paid'
              and (r.checkout_session_id = h.checkout_session_id or lower(r.email) = h.email)
          )
        )
      )
      and not exists (
        select 1 from public.profiles p
        join public.player_intake i on i.user_id = p.id
        where lower(p.email) = h.email and i.table_request = 'seat'
      )
      and (p_exclude is null or not exists (
        select 1 from public.profiles p where p.id = p_exclude and lower(p.email) = h.email
      ))
  ), 0);
$$;

create or replace function public.saturday_table_board()
returns table (
  squad_id uuid,
  squad_name text,
  timeslot_id text,
  starts_on date,
  placed int
)
language sql
stable
security definer
set search_path = public
as $$
  select
    case when auth.uid() is null then null else s.id end,
    case when auth.uid() is null then null else nullif(btrim(s.name), '') end,
    s.timeslot_id,
    s.starts_on,
    (
      select count(*)::int
      from public.characters c
      where c.squad_id = s.id
        and c.archived_at is null
        and not exists (
          select 1 from public.placeholder_profiles pp
          where pp.profile_id = c.user_id and pp.note = 'officer placeholder'
        )
    ) as placed
  from public.squads s
  where s.timeslot_id in ('morning', 'afternoon', 'evening')
    and s.starts_on in (date '2027-01-02', date '2027-01-09');
$$;

create or replace function public.saturday_pending_seats()
returns table (timeslot_id text, starts_on date, pending int)
language sql
stable
security definer
set search_path = public
as $$
  with intake_holds as (
    select
      case when i.held_choice = 'second' then i.second_timeslot_id else i.timeslot_id end as timeslot_id,
      case when i.held_choice = 'second' then i.second_starts_on else i.table_starts_on end as starts_on,
      case when coalesce(i.with_friend, false) then 2 else 1 end as seats
    from public.player_intake i
    where i.table_request = 'seat'
      and coalesce(i.teen_waitlist, false) = false
      and case when i.held_choice = 'second' then i.second_timeslot_id else i.timeslot_id end is not null
      and case when i.held_choice = 'second' then i.second_starts_on else i.table_starts_on end is not null
      and not exists (
        select 1 from public.characters c
        join public.squads s on s.id = c.squad_id
        where c.user_id = i.user_id
          and c.archived_at is null
          and s.timeslot_id = case when i.held_choice = 'second' then i.second_timeslot_id else i.timeslot_id end
          and s.starts_on = case when i.held_choice = 'second' then i.second_starts_on else i.table_starts_on end
      )
  ),
  paid_holds as (
    select
      split_part(sold.slot, ':', 1) as timeslot_id,
      split_part(sold.slot, ':', 2)::date as starts_on,
      sold.seats
    from (
      select
        regexp_replace(
          case
            when coalesce(r.metadata->>'checkout_slot', '') = 'second' then coalesce(r.metadata->>'preferred_slot_2', '')
            else coalesce(nullif(r.metadata->>'seat_slot', ''), r.metadata->>'preferred_slot', '')
          end,
          '^daytime:',
          'afternoon:'
        ) as slot,
        case
          when coalesce(r.metadata->>'joining_with_friend', '') in ('true', 't', 'yes', '1') then 2
          else 1
        end as seats
      from public.site_checkout_records r
      where r.status = 'paid'
        and not exists (
          select 1 from public.profiles p
          join public.player_intake i on i.user_id = p.id
          where lower(p.email) = r.email and i.table_request = 'seat'
        )
    ) sold
    where sold.slot ~ '^(morning|afternoon|evening):[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  ),
  site_holds as (
    select h.timeslot_id, h.starts_on, h.party_size as seats
    from public.site_seat_holds h
    where (
        (h.status = 'active' and h.expires_at > now())
        or (
          h.status = 'converted'
          and not exists (
            select 1 from public.site_checkout_records r
            where r.status = 'paid'
              and (r.checkout_session_id = h.checkout_session_id or lower(r.email) = h.email)
          )
        )
      )
      and not exists (
        select 1 from public.profiles p
        join public.player_intake i on i.user_id = p.id
        where lower(p.email) = h.email and i.table_request = 'seat'
      )
  )
  select timeslot_id, starts_on, sum(seats)::int as pending
  from (
    select * from intake_holds
    union all
    select * from paid_holds
    union all
    select * from site_holds
  ) holds
  group by timeslot_id, starts_on;
$$;

-- ============================================================
-- 4. Hold RPCs
-- ============================================================

create or replace function public.reserve_site_seat_hold(
  p_secret text,
  p_email text,
  p_name text,
  p_timeslot_id text,
  p_starts_on date,
  p_party_size int default 1,
  p_plan text default 'emc_gym_monthly',
  p_expires_at timestamptz default null,
  p_signup_src text default null,
  p_ip_hash text default null,
  p_metadata jsonb default '{}'::jsonb,
  p_hold_token text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_name text := left(btrim(coalesce(p_name, '')), 120);
  v_slot text := public.normalize_timeslot_id(p_timeslot_id);
  v_token text := nullif(btrim(coalesce(p_hold_token, '')), '');
  v_existing public.site_seat_holds%rowtype;
  v_limits public.site_seat_hold_limits%rowtype;
  v_open int;
  v_new public.site_seat_holds%rowtype;
  v_expires timestamptz;
  v_new_token text;
begin
  if not public.site_seat_hold_secret_ok(p_secret) then
    return jsonb_build_object('ok', false, 'code', 'unauthorized', 'error', 'Hold write refused.');
  end if;
  if v_email = '' or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    return jsonb_build_object('ok', false, 'code', 'invalid_email', 'error', 'Enter a valid email address.');
  end if;
  if v_name = '' then
    return jsonb_build_object('ok', false, 'code', 'invalid_name', 'error', 'Enter your name.');
  end if;
  if p_party_size not in (1, 2) then
    return jsonb_build_object('ok', false, 'code', 'invalid_party', 'error', 'Party size must be 1 or 2.');
  end if;
  if p_plan not in ('emc_monthly', 'emc_gym_monthly') then
    return jsonb_build_object('ok', false, 'code', 'invalid_plan', 'error', 'Pick your rate.');
  end if;
  if v_slot is null or p_starts_on not in (date '2027-01-02', date '2027-01-09') then
    return jsonb_build_object('ok', false, 'code', 'invalid_table', 'error', 'Please pick an open Saturday table.');
  end if;

  -- Serialize reservations per table, and per IP so parallel requests cannot beat the IP limits.
  perform pg_advisory_xact_lock(hashtext('emc_seat_hold:' || v_slot || ':' || p_starts_on::text));
  if p_ip_hash is not null then
    perform pg_advisory_xact_lock(hashtext('emc_seat_hold_ip:' || p_ip_hash));
  end if;

  update public.site_seat_holds
  set status = 'expired', updated_at = now()
  where status = 'active' and expires_at <= now();

  select * into v_existing
  from public.site_seat_holds
  where email = v_email and status = 'active'
  limit 1;

  if found then
    -- Knowing the email is not enough. The caller must already hold the token.
    if v_token is null or v_existing.hold_token is distinct from v_token then
      return jsonb_build_object(
        'ok', false,
        'code', 'hold_exists',
        'error', 'A hold is already open for this email. Use the hold you already started, or wait for it to expire.'
      );
    end if;
    if v_existing.timeslot_id = v_slot and v_existing.starts_on = p_starts_on and v_existing.party_size = p_party_size then
      return jsonb_build_object('ok', true, 'reused', true, 'hold', public.site_seat_hold_public_json(v_existing));
    end if;
  end if;

  -- Rate limits: stop one person from holding seats with many email addresses.
  select * into v_limits from public.site_seat_hold_limits where id;
  if p_ip_hash is not null then
    if (select count(*) from public.site_seat_holds
        where source_ip_hash = p_ip_hash and created_at > now() - interval '1 hour') >= coalesce(v_limits.max_holds_per_ip_per_hour, 6) then
      return jsonb_build_object('ok', false, 'code', 'rate_limited', 'error', 'Too many holds from here. Please try again later.');
    end if;
    if (select count(*) from public.site_seat_holds
        where source_ip_hash = p_ip_hash and status = 'active' and email <> v_email) >= coalesce(v_limits.max_active_holds_per_ip, 3) then
      return jsonb_build_object('ok', false, 'code', 'rate_limited', 'error', 'Too many holds from here. Please try again later.');
    end if;
  end if;
  if (select count(*) from public.site_seat_holds
      where email = v_email and created_at > now() - interval '24 hours') >= coalesce(v_limits.max_holds_per_email_per_day, 4) then
    return jsonb_build_object('ok', false, 'code', 'rate_limited', 'error', 'Too many holds for this email today. Please try again later.');
  end if;

  -- Switching tables: release the old hold first so it stops counting.
  if v_existing.id is not null then
    update public.site_seat_holds set status = 'released', updated_at = now() where id = v_existing.id;
  end if;

  select a.open into v_open
  from public.saturday_availability() a
  where a.timeslot_id = v_slot and a.starts_on = p_starts_on;
  v_open := coalesce(v_open, 0);

  if v_open < p_party_size then
    -- Put the previous hold back if the switch failed and it has not expired.
    if v_existing.id is not null and v_existing.expires_at > now() then
      update public.site_seat_holds set status = 'active', updated_at = now() where id = v_existing.id;
    end if;
    return jsonb_build_object(
      'ok', false,
      'code', case when p_party_size = 2 and v_open = 1 then 'pair_no_room' else 'full' end,
      'error', case
        when p_party_size = 2 and v_open = 1 then 'This table has only one seat left, so we will not split you up. Join the waitlist or pick a table with two open seats.'
        else 'That table is full right now. You can join the waitlist free or pick another open table.'
      end
    );
  end if;

  v_expires := least(coalesce(p_expires_at, now() + interval '24 hours'), now() + interval '24 hours');
  if v_expires <= now() then
    return jsonb_build_object('ok', false, 'code', 'closed', 'error', 'Holds for this session are closed.');
  end if;

  v_new_token := 'hld_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into public.site_seat_holds (
    hold_token, email, name, timeslot_id, starts_on, party_size, plan, status, expires_at,
    signup_src, source_ip_hash, metadata
  ) values (
    v_new_token, v_email, v_name, v_slot, p_starts_on, p_party_size, p_plan, 'active', v_expires,
    nullif(left(btrim(coalesce(p_signup_src, '')), 80), ''), p_ip_hash, coalesce(p_metadata, '{}'::jsonb)
  )
  returning * into v_new;

  return jsonb_build_object('ok', true, 'reused', false, 'hold', public.site_seat_hold_public_json(v_new));
end;
$$;

create or replace function public.get_site_seat_hold(p_secret text, p_token text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_row public.site_seat_holds%rowtype;
begin
  if not public.site_seat_hold_secret_ok(p_secret) then
    return jsonb_build_object('ok', false, 'code', 'unauthorized');
  end if;

  update public.site_seat_holds
  set status = 'expired', updated_at = now()
  where hold_token = p_token and status = 'active' and expires_at <= now();

  select * into v_row from public.site_seat_holds where hold_token = p_token limit 1;
  if not found then return null; end if;
  return public.site_seat_hold_public_json(v_row);
end;
$$;

create or replace function public.attach_site_seat_hold_checkout(
  p_secret text,
  p_token text,
  p_checkout_session_id text,
  p_checkout_expires_at timestamptz,
  p_signup_id uuid default null
) returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.site_seat_hold_secret_ok(p_secret) then
    return false;
  end if;
  update public.site_seat_holds
  set checkout_session_id = coalesce(p_checkout_session_id, checkout_session_id),
      checkout_expires_at = coalesce(p_checkout_expires_at, checkout_expires_at),
      signup_id = coalesce(p_signup_id, signup_id),
      updated_at = now()
  where hold_token = p_token
    and status = 'active'
    and expires_at > now();
  return found;
end;
$$;

create or replace function public.release_site_seat_hold(p_secret text, p_token text)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.site_seat_hold_secret_ok(p_secret) then
    return false;
  end if;
  update public.site_seat_holds
  set status = 'released', updated_at = now()
  where hold_token = p_token and status = 'active';
  return found;
end;
$$;

-- Called by the app's Stripe webhook on checkout.session.completed (and async payment success).
-- Idempotent. Honors a late payment only if the seat is still free.
create or replace function public.convert_site_seat_hold(
  p_secret text,
  p_token text,
  p_checkout_session_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_row public.site_seat_holds%rowtype;
  v_open int;
begin
  if not public.site_seat_hold_billing_secret_ok(p_secret) then
    return jsonb_build_object('ok', false, 'result', 'unauthorized');
  end if;

  select * into v_row from public.site_seat_holds where hold_token = p_token for update;
  if not found then
    return jsonb_build_object('ok', false, 'result', 'not_found');
  end if;
  if v_row.status in ('converted', 'paid_unseated') then
    return jsonb_build_object('ok', true, 'result', v_row.status, 'idempotent', true);
  end if;

  perform pg_advisory_xact_lock(hashtext('emc_seat_hold:' || v_row.timeslot_id || ':' || v_row.starts_on::text));

  if v_row.status = 'active' and v_row.expires_at > now() then
    update public.site_seat_holds
    set status = 'converted', checkout_session_id = coalesce(p_checkout_session_id, checkout_session_id), updated_at = now()
    where id = v_row.id;
    return jsonb_build_object('ok', true, 'result', 'converted');
  end if;

  -- Late payment: the hold expired or was released. Count seats without this hold.
  update public.site_seat_holds set status = 'expired', updated_at = now()
  where status = 'active' and expires_at <= now();

  select a.open into v_open
  from public.saturday_availability() a
  where a.timeslot_id = v_row.timeslot_id and a.starts_on = v_row.starts_on;
  v_open := coalesce(v_open, 0);

  if v_open >= v_row.party_size then
    update public.site_seat_holds
    set status = 'converted', checkout_session_id = coalesce(p_checkout_session_id, checkout_session_id), updated_at = now()
    where id = v_row.id;
    return jsonb_build_object('ok', true, 'result', 'honored_late');
  end if;

  update public.site_seat_holds
  set status = 'paid_unseated', checkout_session_id = coalesce(p_checkout_session_id, checkout_session_id), updated_at = now()
  where id = v_row.id;
  return jsonb_build_object('ok', true, 'result', 'paid_unseated');
end;
$$;

-- Called by the webhook on checkout.session.expired when no payment happened.
create or replace function public.expire_site_seat_hold_checkout(p_secret text, p_checkout_session_id text)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.site_seat_hold_billing_secret_ok(p_secret) then
    return false;
  end if;
  update public.site_seat_holds
  set status = case when status = 'active' then 'released' else status end,
      updated_at = now()
  where checkout_session_id = p_checkout_session_id
    and status = 'active';
  -- A 'converted' hold is left alone: payment already completed.
  return found;
end;
$$;

create or replace function public.staff_site_seat_holds()
returns table (
  id uuid,
  email text,
  name text,
  timeslot_id text,
  starts_on date,
  party_size int,
  status text,
  expires_at timestamptz
)
language plpgsql
stable
security definer
set search_path to 'public'
as $$
begin
  if not public.is_staff() then
    raise exception 'Staff only';
  end if;
  return query
  select h.id, h.email, h.name, h.timeslot_id, h.starts_on, h.party_size, h.status, h.expires_at
  from public.site_seat_holds h
  where (h.status = 'active' and h.expires_at > now())
     or h.status = 'paid_unseated'
  order by h.status, h.expires_at, h.email;
end;
$$;

create or replace function public.staff_release_site_seat_hold(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if not public.is_staff() then
    raise exception 'Staff only';
  end if;
  update public.site_seat_holds
  set status = 'released', updated_at = now()
  where id = p_id and status = 'active';
  return found;
end;
$$;

-- ============================================================
-- 5. Grants
-- ============================================================

revoke all on function public.reserve_site_seat_hold(text, text, text, text, date, int, text, timestamptz, text, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.get_site_seat_hold(text, text) from public, anon, authenticated;
revoke all on function public.attach_site_seat_hold_checkout(text, text, text, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.release_site_seat_hold(text, text) from public, anon, authenticated;
revoke all on function public.convert_site_seat_hold(text, text, text) from public, anon, authenticated;
revoke all on function public.expire_site_seat_hold_checkout(text, text) from public, anon, authenticated;
revoke all on function public.staff_site_seat_holds() from public, anon, authenticated;
revoke all on function public.staff_release_site_seat_hold(uuid) from public, anon, authenticated;

-- Same pattern as record_site_checkout: anon may call, the secret is the gate.
grant execute on function public.reserve_site_seat_hold(text, text, text, text, date, int, text, timestamptz, text, text, jsonb, text) to anon;
grant execute on function public.get_site_seat_hold(text, text) to anon;
grant execute on function public.attach_site_seat_hold_checkout(text, text, text, timestamptz, uuid) to anon;
grant execute on function public.release_site_seat_hold(text, text) to anon;
grant execute on function public.convert_site_seat_hold(text, text, text) to anon;
grant execute on function public.expire_site_seat_hold_checkout(text, text) to anon;
grant execute on function public.staff_site_seat_holds() to authenticated;
grant execute on function public.staff_release_site_seat_hold(uuid) to authenticated;

grant execute on function public.saturday_availability() to anon, authenticated;
grant execute on function public.saturday_table_board() to anon, authenticated;
grant execute on function public.saturday_pending_seats() to anon, authenticated;
revoke all on function public.saturday_slot_open_raw(text, uuid) from public, anon, authenticated;
