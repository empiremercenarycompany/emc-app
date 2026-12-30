-- Temporary site seat holds. Disposable database only. @example.test emails only.

update public.site_seat_hold_runtime set write_secret = 'hold-secret-value' where id;
update public.billing_runtime set write_secret = 'checkout-secret-ok' where id = 1;

-- Grants and table privacy.
do $$
begin
  if has_table_privilege('anon', 'public.site_seat_holds', 'select')
     or has_table_privilege('authenticated', 'public.site_seat_holds', 'select') then
    raise exception 'anon or authenticated can read site_seat_holds';
  end if;
  if has_function_privilege('authenticated', 'public.reserve_site_seat_hold(text, text, text, text, date, int, text, timestamptz, text, text, jsonb, text)', 'execute')
     or has_function_privilege('authenticated', 'public.get_site_seat_hold(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.release_site_seat_hold(text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.attach_site_seat_hold_checkout(text, text, text, timestamptz, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.convert_site_seat_hold(text, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public.expire_site_seat_hold_checkout(text, text)', 'execute') then
    raise exception 'authenticated can execute a hold RPC';
  end if;
  if not has_function_privilege('anon', 'public.reserve_site_seat_hold(text, text, text, text, date, int, text, timestamptz, text, text, jsonb, text)', 'execute') then
    raise exception 'anon cannot execute reserve_site_seat_hold';
  end if;
  if public.reserve_site_seat_hold('wrong-secret', 'hold-a@example.test', 'Ada', 'evening', date '2027-01-09') ->> 'code' is distinct from 'unauthorized' then
    raise exception 'a bad hold secret reserved a seat';
  end if;
  if public.convert_site_seat_hold('hold-secret-value', 'hld_missing', 'cs_x') ->> 'result' is distinct from 'unauthorized' then
    raise exception 'the site hold secret converted a hold';
  end if;
end $$;

do $$
declare
  v_before int;
  v_after int;
  v_hold jsonb;
  v_again jsonb;
  v_token text;
  v_switch jsonb;
  v_pair jsonb;
  v_full jsonb;
  v_expired jsonb;
  v_late jsonb;
  v_unseated jsonb;
  v_convert jsonb;
  v_repeat jsonb;
  v_open int;
  v_n int;
  v_expires timestamptz;
  v_officer uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  v_player uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  v_real uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3';
  v_arch uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb4';
  v_squad uuid;
  v_placed int;
begin
  select open into v_before
  from public.saturday_availability()
  where timeslot_id = 'evening' and starts_on = date '2027-01-09';

  v_hold := public.reserve_site_seat_hold(
    'hold-secret-value', 'hold-a@example.test', 'Ada Hold', 'evening', date '2027-01-09',
    1, 'emc_gym_monthly', now() + interval '48 hours', 'site', 'ip-hold-a'
  );
  if coalesce(v_hold ->> 'ok', '') <> 'true' or coalesce(v_hold ->> 'reused', '') <> 'false' then
    raise exception 'first hold failed: %', v_hold;
  end if;
  v_token := v_hold -> 'hold' ->> 'hold_token';
  if v_token is null or v_token not like 'hld_%' then
    raise exception 'hold token missing';
  end if;
  v_expires := (v_hold -> 'hold' ->> 'expires_at')::timestamptz;
  if v_expires > now() + interval '24 hours' + interval '1 minute' then
    raise exception 'hold expiry was not clamped to 24 hours: %', v_expires;
  end if;

  select open into v_after
  from public.saturday_availability()
  where timeslot_id = 'evening' and starts_on = date '2027-01-09';
  if v_after <> v_before - 1 then
    raise exception 'reserve did not lower open by party size, before % after %', v_before, v_after;
  end if;

  -- Knowing the email is not enough to recover the token.
  v_again := public.reserve_site_seat_hold(
    'hold-secret-value', 'hold-a@example.test', 'Ada Hold', 'evening', date '2027-01-09'
  );
  if v_again ->> 'code' is distinct from 'hold_exists' then
    raise exception 'email-only reuse was not refused: %', v_again;
  end if;
  if v_again::text ilike '%' || v_token || '%' or v_again ? 'hold' then
    raise exception 'email-only reuse leaked the hold: %', v_again;
  end if;

  v_again := public.reserve_site_seat_hold(
    'hold-secret-value', 'hold-a@example.test', 'Ada Hold', 'evening', date '2027-01-09',
    1, 'emc_gym_monthly', null, null, 'ip-hold-a', '{}'::jsonb, v_token
  );
  if coalesce(v_again ->> 'ok', '') <> 'true' or coalesce(v_again ->> 'reused', '') <> 'true' then
    raise exception 'token reuse failed: %', v_again;
  end if;
  if v_again -> 'hold' ->> 'hold_token' is distinct from v_token then
    raise exception 'reuse returned a different token';
  end if;
  select open into v_open
  from public.saturday_availability()
  where timeslot_id = 'evening' and starts_on = date '2027-01-09';
  if v_open <> v_after then
    raise exception 'reuse took another seat';
  end if;

  v_switch := public.reserve_site_seat_hold(
    'hold-secret-value', 'hold-a@example.test', 'Ada Hold', 'afternoon', date '2027-01-09',
    1, 'emc_gym_monthly', null, null, 'ip-hold-a', '{}'::jsonb, v_token
  );
  if coalesce(v_switch ->> 'ok', '') <> 'true' or coalesce(v_switch ->> 'reused', '') <> 'false' then
    raise exception 'table switch failed: %', v_switch;
  end if;
  if (select status from public.site_seat_holds where hold_token = v_token) is distinct from 'released' then
    raise exception 'switching tables did not release the old hold';
  end if;
  v_token := v_switch -> 'hold' ->> 'hold_token';
  perform public.release_site_seat_hold('hold-secret-value', v_token);

  -- Pair and full.
  select open into v_open
  from public.saturday_availability()
  where timeslot_id = 'morning' and starts_on = date '2027-01-09';
  for v_n in 1..greatest(v_open - 1, 0) loop
    v_hold := public.reserve_site_seat_hold(
      'hold-secret-value',
      'fill-' || v_n || '@example.test',
      'Fill ' || v_n,
      'morning',
      date '2027-01-09',
      1, 'emc_gym_monthly', null, null, 'ip-fill-' || v_n
    );
    if coalesce(v_hold ->> 'ok', '') <> 'true' then
      raise exception 'could not fill morning table: %', v_hold;
    end if;
  end loop;
  select open into v_open
  from public.saturday_availability()
  where timeslot_id = 'morning' and starts_on = date '2027-01-09';
  if v_open <> 1 then
    raise exception 'expected one seat left, got %', v_open;
  end if;
  v_pair := public.reserve_site_seat_hold(
    'hold-secret-value', 'pair@example.test', 'Pair Hold', 'morning', date '2027-01-09', 2
  );
  if v_pair ->> 'code' is distinct from 'pair_no_room' then
    raise exception 'pair was not refused with one seat left: %', v_pair;
  end if;
  v_hold := public.reserve_site_seat_hold(
    'hold-secret-value', 'last-seat@example.test', 'Last Seat', 'morning', date '2027-01-09'
  );
  if coalesce(v_hold ->> 'ok', '') <> 'true' then
    raise exception 'last single seat was refused: %', v_hold;
  end if;
  v_full := public.reserve_site_seat_hold(
    'hold-secret-value', 'full@example.test', 'Full Hold', 'morning', date '2027-01-09'
  );
  if v_full ->> 'code' is distinct from 'full' then
    raise exception 'full table was not refused: %', v_full;
  end if;

  -- Expired holds stop counting.
  select open into v_before
  from public.saturday_availability()
  where timeslot_id = 'afternoon' and starts_on = date '2027-01-02';
  v_hold := public.reserve_site_seat_hold(
    'hold-secret-value', 'expire-me@example.test', 'Expire Me', 'afternoon', date '2027-01-02'
  );
  v_token := v_hold -> 'hold' ->> 'hold_token';
  update public.site_seat_holds set expires_at = now() - interval '1 minute' where hold_token = v_token;
  select open into v_after
  from public.saturday_availability()
  where timeslot_id = 'afternoon' and starts_on = date '2027-01-02';
  if v_after <> v_before then
    raise exception 'expired hold still counted, before % after %', v_before, v_after;
  end if;

  -- Late payment, seat still free.
  v_late := public.convert_site_seat_hold('checkout-secret-ok', v_token, 'cs_late_free');
  if v_late ->> 'result' is distinct from 'honored_late' then
    raise exception 'late payment with a free seat was %', v_late;
  end if;
  v_repeat := public.convert_site_seat_hold('checkout-secret-ok', v_token, 'cs_late_free');
  if coalesce(v_repeat ->> 'idempotent', '') <> 'true' then
    raise exception 'convert was not idempotent: %', v_repeat;
  end if;

  -- Converted hold stops counting once the paid row exists.
  select open into v_before
  from public.saturday_availability()
  where timeslot_id = 'afternoon' and starts_on = date '2027-01-02';
  insert into public.site_checkout_records (email, status, plan, metadata, checkout_session_id, paid_at)
  values (
    'expire-me@example.test',
    'paid',
    'emc_gym_monthly',
    jsonb_build_object('preferred_slot', 'afternoon:2027-01-02', 'seat_slot', 'daytime:2027-01-02'),
    'cs_late_free',
    now()
  );
  -- The paid row uses daytime, which maps to afternoon. One paid seat, converted hold no longer counted.
  select open into v_after
  from public.saturday_availability()
  where timeslot_id = 'afternoon' and starts_on = date '2027-01-02';
  if v_after <> v_before then
    raise exception 'converted hold was counted twice after payment, before % after %', v_before, v_after;
  end if;

  -- Late payment when the seat is gone.
  select open into v_open
  from public.saturday_availability()
  where timeslot_id = 'evening' and starts_on = date '2027-01-02';
  for v_n in 1..greatest(v_open, 0) loop
    v_hold := public.reserve_site_seat_hold(
      'hold-secret-value',
      'gone-' || v_n || '@example.test',
      'Gone ' || v_n,
      'evening',
      date '2027-01-02',
      1, 'emc_gym_monthly', null, null, 'ip-gone-' || v_n
    );
    if coalesce(v_hold ->> 'ok', '') <> 'true' then
      raise exception 'could not fill evening table: %', v_hold;
    end if;
  end loop;
  insert into public.site_seat_holds (
    hold_token, email, name, timeslot_id, starts_on, party_size, plan, status, expires_at
  ) values (
    'hld_late_full', 'late-full@example.test', 'Late Full', 'evening', date '2027-01-02',
    1, 'emc_gym_monthly', 'expired', now() - interval '2 hours'
  );
  v_unseated := public.convert_site_seat_hold('checkout-secret-ok', 'hld_late_full', 'cs_late_full');
  if v_unseated ->> 'result' is distinct from 'paid_unseated' then
    raise exception 'late payment on a full table was %', v_unseated;
  end if;

  -- Checkout expiry releases an active hold and leaves a converted hold alone.
  v_hold := public.reserve_site_seat_hold(
    'hold-secret-value', 'checkout-expire@example.test', 'Checkout Expire', 'afternoon', date '2027-01-09'
  );
  v_token := v_hold -> 'hold' ->> 'hold_token';
  if not public.attach_site_seat_hold_checkout('hold-secret-value', v_token, 'cs_expire_active', now() + interval '2 hours') then
    raise exception 'could not attach checkout to an active hold';
  end if;
  if not public.expire_site_seat_hold_checkout('checkout-secret-ok', 'cs_expire_active') then
    raise exception 'expired checkout did not release the active hold';
  end if;
  if (select status from public.site_seat_holds where hold_token = v_token) is distinct from 'released' then
    raise exception 'active hold was not released after checkout expiry';
  end if;
  if public.expire_site_seat_hold_checkout('checkout-secret-ok', 'cs_expire_active') then
    raise exception 'expire was not safe to repeat';
  end if;

  v_hold := public.reserve_site_seat_hold(
    'hold-secret-value', 'converted-keep@example.test', 'Converted Keep', 'afternoon', date '2027-01-09'
  );
  v_token := v_hold -> 'hold' ->> 'hold_token';
  perform public.attach_site_seat_hold_checkout('hold-secret-value', v_token, 'cs_keep_converted', now() + interval '2 hours');
  v_convert := public.convert_site_seat_hold('checkout-secret-ok', v_token, 'cs_keep_converted');
  if v_convert ->> 'result' is distinct from 'converted' then
    raise exception 'active convert failed: %', v_convert;
  end if;
  perform public.expire_site_seat_hold_checkout('checkout-secret-ok', 'cs_keep_converted');
  if (select status from public.site_seat_holds where hold_token = v_token) is distinct from 'converted' then
    raise exception 'expire released a converted hold';
  end if;

  -- Rate limits. Reuse of the same email on the same table stays allowed.
  v_hold := public.reserve_site_seat_hold(
    'hold-secret-value', 'rate-email@example.test', 'Rate Email', 'afternoon', date '2027-01-09',
    1, 'emc_gym_monthly', null, null, 'ip-rate-email'
  );
  v_token := v_hold -> 'hold' ->> 'hold_token';
  for v_n in 1..3 loop
    perform public.release_site_seat_hold('hold-secret-value', v_token);
    v_hold := public.reserve_site_seat_hold(
      'hold-secret-value', 'rate-email@example.test', 'Rate Email', 'afternoon', date '2027-01-09',
      1, 'emc_gym_monthly', null, null, 'ip-rate-email'
    );
    if coalesce(v_hold ->> 'ok', '') <> 'true' then
      raise exception 'email hold % failed: %', v_n + 1, v_hold;
    end if;
    v_token := v_hold -> 'hold' ->> 'hold_token';
  end loop;
  v_again := public.reserve_site_seat_hold(
    'hold-secret-value', 'rate-email@example.test', 'Rate Email', 'afternoon', date '2027-01-09',
    1, 'emc_gym_monthly', null, null, 'ip-rate-email', '{}'::jsonb, v_token
  );
  if coalesce(v_again ->> 'reused', '') <> 'true' then
    raise exception 'reuse was blocked by the email rate limit: %', v_again;
  end if;
  perform public.release_site_seat_hold('hold-secret-value', v_token);
  v_again := public.reserve_site_seat_hold(
    'hold-secret-value', 'rate-email@example.test', 'Rate Email', 'afternoon', date '2027-01-09'
  );
  if v_again ->> 'code' is distinct from 'rate_limited' then
    raise exception 'fifth email hold was not rate limited: %', v_again;
  end if;

  for v_n in 1..3 loop
    v_hold := public.reserve_site_seat_hold(
      'hold-secret-value',
      'ip-active-' || v_n || '@example.test',
      'IP Active ' || v_n,
      'afternoon',
      date '2027-01-09',
      1, 'emc_gym_monthly', null, null, 'ip-shared-active'
    );
    if coalesce(v_hold ->> 'ok', '') <> 'true' then
      raise exception 'ip hold % failed: %', v_n, v_hold;
    end if;
  end loop;
  v_again := public.reserve_site_seat_hold(
    'hold-secret-value', 'ip-active-4@example.test', 'IP Active 4', 'afternoon', date '2027-01-09',
    1, 'emc_gym_monthly', null, null, 'ip-shared-active'
  );
  if v_again ->> 'code' is distinct from 'rate_limited' then
    raise exception 'fourth simultaneous IP hold was not rate limited: %', v_again;
  end if;

  -- Officer placeholders and archived characters do not take a seat. Player placeholders do.
  insert into auth.users (id, email) values
    (v_officer, 'officer-hold@example.test'),
    (v_player, 'player-hold@example.test'),
    (v_real, 'real-hold@example.test'),
    (v_arch, 'arch-hold@example.test');
  insert into public.placeholder_profiles (profile_id, note) values
    (v_officer, 'officer placeholder'),
    (v_player, 'player placeholder')
  on conflict (profile_id) do update set note = excluded.note;

  select id into v_squad
  from public.squads
  where timeslot_id = 'evening' and starts_on = date '2027-01-09'
  limit 1;
  if v_squad is null then
    insert into public.squads (guild_id, name, max_size, timeslot_id, starts_on)
    values ('11111111-1111-4111-8111-111111111111', 'Hold count test', 6, 'evening', date '2027-01-09')
    returning id into v_squad;
  end if;

  select open into v_before
  from public.saturday_availability()
  where timeslot_id = 'evening' and starts_on = date '2027-01-09';
  select placed into v_placed
  from public.saturday_table_board()
  where timeslot_id = 'evening' and starts_on = date '2027-01-09';

  perform set_config('emc.character_create', 'on', true);
  perform set_config('emc.staff_write', 'on', true);
  insert into public.characters (id, user_id, guild_id, squad_id, name, archived_at) values
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', v_officer, '11111111-1111-4111-8111-111111111111', v_squad, 'Officer Standin', null),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', v_player, '11111111-1111-4111-8111-111111111111', v_squad, 'Player Standin', null),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03', v_real, '11111111-1111-4111-8111-111111111111', v_squad, 'Real Recruit', null),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb04', v_arch, '11111111-1111-4111-8111-111111111111', v_squad, 'Archived Recruit', now());

  select open into v_after
  from public.saturday_availability()
  where timeslot_id = 'evening' and starts_on = date '2027-01-09';
  if v_after <> v_before - 2 then
    raise exception 'placeholder counting is wrong, before % after %', v_before, v_after;
  end if;
  if (
    select placed from public.saturday_table_board()
    where timeslot_id = 'evening' and starts_on = date '2027-01-09'
  ) <> v_placed + 2 then
    raise exception 'staff board counted an officer placeholder or archived character';
  end if;
end $$;

delete from public.characters where id::text like 'bbbbbbbb-%';
delete from public.placeholder_profiles where profile_id::text like 'bbbbbbbb-%';
delete from public.profiles where id::text like 'bbbbbbbb-%';
delete from auth.users where id::text like 'bbbbbbbb-%';
