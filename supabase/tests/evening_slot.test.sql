-- Evening slot is 8-11 PM America/Denver. Re-running the move is safe.
-- Company calendar dates stay on Saturday across DST and the UTC rollover.

do $$
declare
  v_start timestamptz;
  v_end timestamptz;
begin
  if not exists (
    select 1 from public.session_timeslots
    where id = 'evening'
      and label = '8–11'
      and start_time = time '20:00'
      and end_time = time '23:00'
      and time_zone = 'America/Denver'
  ) then
    raise exception 'evening is not 8-11 PM America/Denver';
  end if;

  -- Jan 2 2027 is MST. 8 PM and 11 PM Denver are Sunday in UTC, Saturday on the company clock.
  v_start := timestamp '2027-01-02 20:00' at time zone 'America/Denver';
  v_end := timestamp '2027-01-02 23:00' at time zone 'America/Denver';
  if (v_start at time zone 'UTC')::date is distinct from date '2027-01-03' then
    raise exception 'Jan 2 evening start did not roll to the next UTC date';
  end if;
  if public.company_calendar_date(v_start) is distinct from date '2027-01-02' then
    raise exception 'Jan 2 evening start left Saturday: %', public.company_calendar_date(v_start);
  end if;
  if public.company_calendar_date(v_end) is distinct from date '2027-01-02' then
    raise exception 'Jan 2 evening end left Saturday: %', public.company_calendar_date(v_end);
  end if;

  -- March 13 2027 is the Saturday before the March 14 DST change, still MST.
  v_start := timestamp '2027-03-13 20:00' at time zone 'America/Denver';
  v_end := timestamp '2027-03-13 23:00' at time zone 'America/Denver';
  if public.company_calendar_date(v_start) is distinct from date '2027-03-13' then
    raise exception 'March 13 evening start left Saturday';
  end if;
  if public.company_calendar_date(v_end) is distinct from date '2027-03-13' then
    raise exception 'March 13 evening end left Saturday';
  end if;

  -- March 20 2027 is the first Saturday after DST, MDT.
  v_start := timestamp '2027-03-20 20:00' at time zone 'America/Denver';
  v_end := timestamp '2027-03-20 23:00' at time zone 'America/Denver';
  if (v_start at time zone 'UTC') is distinct from timestamptz '2027-03-21 02:00:00+00' then
    raise exception 'March 20 evening start is not 02:00 UTC';
  end if;
  if public.company_calendar_date(v_start) is distinct from date '2027-03-20' then
    raise exception 'March 20 evening start left Saturday';
  end if;
  if public.company_calendar_date(v_end) is distinct from date '2027-03-20' then
    raise exception 'March 20 evening end left Saturday';
  end if;
end $$;

-- Running the timeslot update again must leave the new row in place.
update public.session_timeslots
set
  label = '8–11',
  start_time = time '20:00',
  end_time = time '23:00',
  time_zone = 'America/Denver'
where id = 'evening';

do $$
begin
  if not exists (
    select 1 from public.session_timeslots
    where id = 'evening'
      and label = '8–11'
      and start_time = time '20:00'
      and end_time = time '23:00'
  ) then
    raise exception 'repeating the evening update changed the slot';
  end if;
  if exists (
    select 1 from public.session_timeslots
    where id = 'afternoon'
      and (start_time is distinct from time '13:00' or end_time is distinct from time '16:00')
  ) then
    raise exception 'afternoon times changed';
  end if;
end $$;

do $$
declare
  v_evening uuid;
  v_morning uuid;
  v_past uuid;
  v_upcoming uuid;
  v_already uuid;
  v_midnight uuid;
  v_morning_session uuid;
  v_when timestamptz;
begin
  select id into v_evening from public.squads where timeslot_id = 'evening' limit 1;
  if v_evening is null then
    insert into public.squads (guild_id, name, max_size, timeslot_id, starts_on)
    values ('11111111-1111-4111-8111-111111111111', 'Evening test', 6, 'evening', date '2027-01-02')
    returning id into v_evening;
  end if;

  select id into v_morning from public.squads where timeslot_id = 'morning' limit 1;
  if v_morning is null then
    insert into public.squads (guild_id, name, max_size, timeslot_id, starts_on)
    values ('11111111-1111-4111-8111-111111111111', 'Morning test', 6, 'morning', date '2027-01-02')
    returning id into v_morning;
  end if;

  insert into public.sessions (guild_id, squad_id, title, session_date, scheduled_at)
  values (
    '11111111-1111-4111-8111-111111111111',
    v_evening,
    'Past evening',
    date '2026-12-26',
    timestamp '2026-12-26 19:00' at time zone 'America/Denver'
  )
  returning id into v_past;

  insert into public.sessions (guild_id, squad_id, title, session_date, scheduled_at)
  values (
    '11111111-1111-4111-8111-111111111111',
    v_evening,
    'Upcoming evening',
    date '2027-01-02',
    timestamp '2027-01-02 19:00' at time zone 'America/Denver'
  )
  returning id into v_upcoming;

  insert into public.sessions (guild_id, squad_id, title, session_date, scheduled_at)
  values (
    '11111111-1111-4111-8111-111111111111',
    v_evening,
    'Already moved evening',
    date '2027-01-09',
    timestamp '2027-01-09 20:00' at time zone 'America/Denver'
  )
  returning id into v_already;

  insert into public.sessions (guild_id, squad_id, title, session_date, scheduled_at)
  values (
    '11111111-1111-4111-8111-111111111111',
    v_evening,
    'Date only evening',
    date '2027-01-16',
    date '2027-01-16'
  )
  returning id into v_midnight;

  insert into public.sessions (guild_id, squad_id, title, session_date, scheduled_at)
  values (
    '11111111-1111-4111-8111-111111111111',
    v_morning,
    'Morning stays',
    date '2027-01-02',
    timestamp '2027-01-02 09:00' at time zone 'America/Denver'
  )
  returning id into v_morning_session;

  update public.sessions s
  set scheduled_at = ((s.session_date + time '20:00') at time zone 'America/Denver')
  from public.squads q
  where s.squad_id = q.id
    and q.timeslot_id = 'evening'
    and s.session_date >= date '2027-01-02'
    and (s.scheduled_at at time zone 'America/Denver')::date = s.session_date
    and (s.scheduled_at at time zone 'America/Denver')::time = time '19:00';

  select scheduled_at into v_when from public.sessions where id = v_past;
  if (v_when at time zone 'America/Denver')::time is distinct from time '19:00' then
    raise exception 'a past evening session moved';
  end if;

  select scheduled_at into v_when from public.sessions where id = v_upcoming;
  if (v_when at time zone 'America/Denver') is distinct from timestamp '2027-01-02 20:00' then
    raise exception 'an upcoming evening session did not move to 8 PM Denver';
  end if;
  if public.company_calendar_date(v_when) is distinct from date '2027-01-02' then
    raise exception 'the moved evening session left Saturday';
  end if;

  select scheduled_at into v_when from public.sessions where id = v_already;
  if (v_when at time zone 'America/Denver')::time is distinct from time '20:00' then
    raise exception 'an already moved evening session changed';
  end if;

  select scheduled_at into v_when from public.sessions where id = v_midnight;
  if (v_when at time zone 'America/Denver')::time is distinct from time '00:00'
     and (v_when at time zone 'UTC')::time is distinct from time '00:00' then
    raise exception 'a date-only evening session was rewritten';
  end if;

  select scheduled_at into v_when from public.sessions where id = v_morning_session;
  if (v_when at time zone 'America/Denver')::time is distinct from time '09:00' then
    raise exception 'a morning session moved';
  end if;
end $$;
