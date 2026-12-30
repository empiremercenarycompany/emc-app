-- Saturday afternoon moved from 2-5 PM to 1-4 PM America/Denver.
-- Fresh databases still insert the old 2-5 row in 20261028120000_attribute_awards.sql.
-- This update is safe to run again on a database that already has the new times.

update public.session_timeslots
set
  label = '1–4',
  start_time = time '13:00',
  end_time = time '16:00',
  time_zone = 'America/Denver'
where id = 'afternoon';
