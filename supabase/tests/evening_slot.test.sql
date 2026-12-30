-- Morning is 8-11 AM and evening is 7-10 PM America/Denver.
-- Re-running the correction is safe. Company dates stay on Saturday across DST.

do $$
declare
  v_start timestamptz;
  v_end timestamptz;
begin
  if not exists (
    select 1 from public.session_timeslots
    where id = 'morning'
      and label = '8–11'
      and start_time = time '08:00'
      and end_time = time '11:00'
      and time_zone = 'America/Denver'
  ) then
    raise exception 'morning is not 8-11 AM America/Denver';
  end if;
  if not exists (
    select 1 from public.session_timeslots
    where id = 'evening'
      and label = '7–10'
      and start_time = time '19:00'
      and end_time = time '22:00'
      and time_zone = 'America/Denver'
  ) then
    raise exception 'evening is not 7-10 PM America/Denver';
  end if;
  if not exists (
    select 1 from public.session_timeslots
    where id = 'afternoon'
      and start_time = time '13:00'
      and end_time = time '16:00'
  ) then
    raise exception 'afternoon times changed';
  end if;

  -- Jan 2 2027 is MST. 7 PM and 10 PM Denver are Sunday in UTC, Saturday on the company clock.
  v_start := timestamp '2027-01-02 19:00' at time zone 'America/Denver';
  v_end := timestamp '2027-01-02 22:00' at time zone 'America/Denver';
  if (v_start at time zone 'UTC')::date is distinct from date '2027-01-03' then
    raise exception 'Jan 2 evening start did not roll to the next UTC date';
  end if;
  if public.company_calendar_date(v_start) is distinct from date '2027-01-02' then
    raise exception 'Jan 2 evening start left Saturday: %', public.company_calendar_date(v_start);
  end if;
  if public.company_calendar_date(v_end) is distinct from date '2027-01-02' then
    raise exception 'Jan 2 evening end left Saturday: %', public.company_calendar_date(v_end);
  end if;

  v_start := timestamp '2027-01-02 08:00' at time zone 'America/Denver';
  v_end := timestamp '2027-01-02 11:00' at time zone 'America/Denver';
  if public.company_calendar_date(v_start) is distinct from date '2027-01-02' then
    raise exception 'Jan 2 morning start left Saturday';
  end if;
  if public.company_calendar_date(v_end) is distinct from date '2027-01-02' then
    raise exception 'Jan 2 morning end left Saturday';
  end if;

  -- March 13 2027 is the Saturday before the March 14 DST change, still MST.
  v_start := timestamp '2027-03-13 08:00' at time zone 'America/Denver';
  if public.company_calendar_date(v_start) is distinct from date '2027-03-13' then
    raise exception 'March 13 morning start left Saturday';
  end if;
  v_start := timestamp '2027-03-13 19:00' at time zone 'America/Denver';
  v_end := timestamp '2027-03-13 22:00' at time zone 'America/Denver';
  if public.company_calendar_date(v_start) is distinct from date '2027-03-13' then
    raise exception 'March 13 evening start left Saturday';
  end if;
  if public.company_calendar_date(v_end) is distinct from date '2027-03-13' then
    raise exception 'March 13 evening end left Saturday';
  end if;

  -- March 20 2027 is the first Saturday after DST, MDT.
  v_start := timestamp '2027-03-20 08:00' at time zone 'America/Denver';
  if (v_start at time zone 'UTC') is distinct from timestamptz '2027-03-20 14:00:00+00' then
    raise exception 'March 20 morning start is not 14:00 UTC';
  end if;
  if public.company_calendar_date(v_start) is distinct from date '2027-03-20' then
    raise exception 'March 20 morning start left Saturday';
  end if;
  v_start := timestamp '2027-03-20 19:00' at time zone 'America/Denver';
  v_end := timestamp '2027-03-20 22:00' at time zone 'America/Denver';
  if (v_start at time zone 'UTC') is distinct from timestamptz '2027-03-21 01:00:00+00' then
    raise exception 'March 20 evening start is not 01:00 UTC';
  end if;
  if public.company_calendar_date(v_start) is distinct from date '2027-03-20' then
    raise exception 'March 20 evening start left Saturday';
  end if;
  if public.company_calendar_date(v_end) is distinct from date '2027-03-20' then
    raise exception 'March 20 evening end left Saturday';
  end if;
end $$;

-- Running the correction again must leave the new rows in place.
update public.session_timeslots
set label = '8–11', start_time = time '08:00', end_time = time '11:00', time_zone = 'America/Denver'
where id = 'morning';

update public.session_timeslots
set label = '7–10', start_time = time '19:00', end_time = time '22:00', time_zone = 'America/Denver'
where id = 'evening';

do $$
declare
  v_rbm uuid;
  v_evening uuid;
  v_morning uuid;
  v_past uuid;
  v_evening_session uuid;
  v_morning_session uuid;
  v_rbm_session uuid;
  v_when timestamptz;
  v_slot text;
  v_start date;
begin
  select id into v_rbm from public.squads where name = 'RBM' limit 1;
  if v_rbm is null then
    raise exception 'RBM is missing';
  end if;

  update public.squads set timeslot_id = null, starts_on = null where timeslot_id in ('morning', 'evening');

  update public.squads
  set timeslot_id = 'evening', starts_on = date '2027-01-02'
  where id = v_rbm;

  insert into public.sessions (guild_id, squad_id, title, session_date, scheduled_at)
  values (
    '11111111-1111-4111-8111-111111111111',
    v_rbm,
    'Past RBM evening',
    date '2026-12-26',
    timestamp '2026-12-26 19:00' at time zone 'America/Denver'
  )
  returning id into v_past;

  insert into public.squads (guild_id, name, max_size, timeslot_id, starts_on)
  values ('11111111-1111-4111-8111-111111111111', 'Evening test', 6, 'evening', date '2027-01-09')
  returning id into v_evening;

  insert into public.sessions (guild_id, squad_id, title, session_date, scheduled_at)
  values (
    '11111111-1111-4111-8111-111111111111',
    v_evening,
    'Upcoming evening still at 8 PM',
    date '2027-01-09',
    timestamp '2027-01-09 20:00' at time zone 'America/Denver'
  )
  returning id into v_evening_session;

  insert into public.squads (guild_id, name, max_size, timeslot_id, starts_on)
  values ('11111111-1111-4111-8111-111111111111', 'Morning test', 6, 'morning', date '2027-01-09')
  returning id into v_morning;

  insert into public.sessions (guild_id, squad_id, title, session_date, scheduled_at)
  values (
    '11111111-1111-4111-8111-111111111111',
    v_morning,
    'Upcoming morning still at 9 AM',
    date '2027-01-09',
    timestamp '2027-01-09 09:00' at time zone 'America/Denver'
  )
  returning id into v_morning_session;

  insert into public.sessions (guild_id, squad_id, title, session_date, scheduled_at)
  values (
    '11111111-1111-4111-8111-111111111111',
    v_rbm,
    'RBM upcoming evening clock',
    date '2027-01-16',
    timestamp '2027-01-16 20:00' at time zone 'America/Denver'
  )
  returning id into v_rbm_session;

  update public.sessions s
  set scheduled_at = ((s.session_date + time '19:00') at time zone 'America/Denver')
  from public.squads q
  where s.squad_id = q.id
    and q.timeslot_id = 'evening'
    and s.session_date >= date '2027-01-02'
    and (s.scheduled_at at time zone 'America/Denver')::date = s.session_date
    and (s.scheduled_at at time zone 'America/Denver')::time = time '20:00';

  update public.sessions s
  set scheduled_at = ((s.session_date + time '08:00') at time zone 'America/Denver')
  from public.squads q
  where s.squad_id = q.id
    and q.timeslot_id = 'morning'
    and s.session_date >= date '2027-01-02'
    and (s.scheduled_at at time zone 'America/Denver')::date = s.session_date
    and (s.scheduled_at at time zone 'America/Denver')::time = time '09:00';

  update public.squads
  set timeslot_id = 'morning', starts_on = date '2027-01-02'
  where id = v_rbm
    and timeslot_id = 'evening'
    and starts_on = date '2027-01-02'
    and not exists (
      select 1 from public.squads other
      where other.guild_id = squads.guild_id
        and other.id <> squads.id
        and other.timeslot_id = 'morning'
        and other.starts_on = date '2027-01-02'
    );

  update public.sessions s
  set scheduled_at = ((s.session_date + time '08:00') at time zone 'America/Denver')
  from public.squads q
  where s.squad_id = q.id
    and q.id = v_rbm
    and s.session_date >= date '2027-01-02'
    and (s.scheduled_at at time zone 'America/Denver')::date = s.session_date
    and (s.scheduled_at at time zone 'America/Denver')::time in (time '19:00', time '20:00');

  select timeslot_id, starts_on into v_slot, v_start from public.squads where id = v_rbm;
  if v_slot is distinct from 'morning' or v_start is distinct from date '2027-01-02' then
    raise exception 'RBM is not on the Jan 2 morning table';
  end if;
  if exists (
    select 1 from public.squads
    where timeslot_id = 'evening' and starts_on = date '2027-01-02'
  ) then
    raise exception 'the Jan 2 evening table is not open';
  end if;

  select scheduled_at into v_when from public.sessions where id = v_past;
  if (v_when at time zone 'America/Denver')::time is distinct from time '19:00' then
    raise exception 'a past evening session moved';
  end if;

  select scheduled_at into v_when from public.sessions where id = v_evening_session;
  if (v_when at time zone 'America/Denver') is distinct from timestamp '2027-01-09 19:00' then
    raise exception 'an upcoming evening session did not return to 7 PM Denver';
  end if;

  select scheduled_at into v_when from public.sessions where id = v_morning_session;
  if (v_when at time zone 'America/Denver') is distinct from timestamp '2027-01-09 08:00' then
    raise exception 'an upcoming morning session did not move to 8 AM Denver';
  end if;
  if public.company_calendar_date(v_when) is distinct from date '2027-01-09' then
    raise exception 'the moved morning session left Saturday';
  end if;

  select scheduled_at into v_when from public.sessions where id = v_rbm_session;
  if (v_when at time zone 'America/Denver')::time is distinct from time '08:00' then
    raise exception 'an RBM session did not move to the morning clock';
  end if;
end $$;
