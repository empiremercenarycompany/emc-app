-- Saturday evening moved from 7-10 PM to 8-11 PM America/Denver.
-- Fresh databases still insert the old 7-10 row in 20261028120000_attribute_awards.sql.
-- This update is safe to run again on a database that already has the new times.
-- The slot id stays evening. Morning and afternoon rows are not changed.
-- Past table sessions keep the scheduled_at they already have.

update public.session_timeslots
set
  label = '8–11',
  start_time = time '20:00',
  end_time = time '23:00',
  time_zone = 'America/Denver'
where id = 'evening';

-- Upcoming evening tables from 2027-01-02, both alternating squads.
-- Only rows whose Denver clock is still the old 7:00 PM start move to 8:00 PM.
-- Date-only midnight rows stay midnight. Rows already at 8:00 PM stay put.
update public.sessions s
set scheduled_at = ((s.session_date + time '20:00') at time zone 'America/Denver')
from public.squads q
where s.squad_id = q.id
  and q.timeslot_id = 'evening'
  and s.session_date >= date '2027-01-02'
  and (s.scheduled_at at time zone 'America/Denver')::date = s.session_date
  and (s.scheduled_at at time zone 'America/Denver')::time = time '19:00';
