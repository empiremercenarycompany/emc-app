-- Correction: 8-11 belongs on Saturday morning, not evening.
-- Evening returns to 7-10 PM America/Denver. Morning moves from 9-12 to 8-11 AM.
-- Fresh databases still insert the original rows, then 20261230190000 moves evening to 8-11 PM.
-- This update is safe to run again if live rows are already corrected.
-- Slot ids stay morning, afternoon, and evening. Afternoon is unchanged.
-- Past table sessions keep the scheduled_at they already have.

update public.session_timeslots
set
  label = '8–11',
  start_time = time '08:00',
  end_time = time '11:00',
  time_zone = 'America/Denver'
where id = 'morning';

update public.session_timeslots
set
  label = '7–10',
  start_time = time '19:00',
  end_time = time '22:00',
  time_zone = 'America/Denver'
where id = 'evening';

-- Upcoming evening tables from 2027-01-02. Only a Denver 8:00 PM start returns to 7:00 PM.
update public.sessions s
set scheduled_at = ((s.session_date + time '19:00') at time zone 'America/Denver')
from public.squads q
where s.squad_id = q.id
  and q.timeslot_id = 'evening'
  and s.session_date >= date '2027-01-02'
  and (s.scheduled_at at time zone 'America/Denver')::date = s.session_date
  and (s.scheduled_at at time zone 'America/Denver')::time = time '20:00';

-- Upcoming morning tables from 2027-01-02. Only a Denver 9:00 AM start moves to 8:00 AM.
update public.sessions s
set scheduled_at = ((s.session_date + time '08:00') at time zone 'America/Denver')
from public.squads q
where s.squad_id = q.id
  and q.timeslot_id = 'morning'
  and s.session_date >= date '2027-01-02'
  and (s.scheduled_at at time zone 'America/Denver')::date = s.session_date
  and (s.scheduled_at at time zone 'America/Denver')::time = time '09:00';

-- Red Bull Monster Squad plays the Jan 2 morning table. That rotation's evening table stays open.
-- Move only when RBM is still on Jan 2 evening and Jan 2 morning is free or already RBM.
update public.squads
set timeslot_id = 'morning',
    starts_on = date '2027-01-02'
where name in ('RBM', 'Red Bull Monster', 'Red Bull Monster Squad')
  and timeslot_id = 'evening'
  and starts_on = date '2027-01-02'
  and not exists (
    select 1
    from public.squads other
    where other.guild_id = squads.guild_id
      and other.id <> squads.id
      and other.timeslot_id = 'morning'
      and other.starts_on = date '2027-01-02'
  );

-- RBM sessions that still carry an evening start move to the morning clock.
update public.sessions s
set scheduled_at = ((s.session_date + time '08:00') at time zone 'America/Denver')
from public.squads q
where s.squad_id = q.id
  and q.name in ('RBM', 'Red Bull Monster', 'Red Bull Monster Squad')
  and q.timeslot_id = 'morning'
  and q.starts_on = date '2027-01-02'
  and s.session_date >= date '2027-01-02'
  and (s.scheduled_at at time zone 'America/Denver')::date = s.session_date
  and (s.scheduled_at at time zone 'America/Denver')::time in (time '19:00', time '20:00');
