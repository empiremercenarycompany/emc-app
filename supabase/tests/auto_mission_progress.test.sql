-- Automatic mission progress. Disposable database only. Synthetic rows only.

-- Fresh database after migrations has no January missions, so no mappings yet.
do $$
begin
  if to_regclass('public.mission_progress_mappings') is null then
    raise exception 'mapping table missing';
  end if;
  if (select count(*) from public.mission_progress_mappings) <> 0 then
    raise exception 'fresh database seeded mappings without missions';
  end if;
end $$;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'harbor-a@example.test'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'harbor-b@example.test'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'harbor-ccc@example.test'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', 'harbor-rbm@example.test'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', 'harbor-none@example.test'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6', 'harbor-test@example.test'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7', 'harbor-dm@example.test');

select set_config('emc.profile_admin', 'on', false);
update public.profiles set app_role = 'dm' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7';
select set_config('emc.profile_admin', 'off', false);

select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', false);
set role authenticated;
select public.create_character('Harbor A', 'Oak', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', false);
set role authenticated;
select public.create_character('Harbor B', 'Oak', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', false);
set role authenticated;
select public.create_character('Harbor C', 'Oak', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4', false);
set role authenticated;
select public.create_character('Harbor D', 'Oak', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5', false);
set role authenticated;
select public.create_character('Harbor E', 'Oak', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6', false);
set role authenticated;
select public.create_character('Harbor F', 'Oak', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7', false);
set role authenticated;
select public.create_character('Harbor DM', 'Oak', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;

insert into public.squads (id, guild_id, name)
values ('12121212-1212-4121-8121-121212121211', '11111111-1111-4111-8111-111111111111', 'TEST');

select set_config('emc.staff_write', 'on', false);
update public.characters set squad_id = (select id from public.squads where name = 'CCC')
where user_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3');
update public.characters set squad_id = (select id from public.squads where name = 'RBM')
where user_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4');
update public.characters set squad_id = '12121212-1212-4121-8121-121212121211'
where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6';
select set_config('emc.staff_write', 'off', false);

insert into public.missions (id, guild_id, squad_id, title, type, status, start_date, end_date) values
  ('7c6adc7c-97e8-4081-875e-07dcb195c101', '11111111-1111-4111-8111-111111111111', null, 'Hold the Harbor Line', 'campaign', 'active', date '2027-01-01', date '2027-01-31'),
  ('8cc89e10-beeb-4c92-89f3-8f5010aa8792', '11111111-1111-4111-8111-111111111111', null, 'Chart the Storm Coast', 'campaign', 'active', date '2027-01-01', date '2027-01-31'),
  ('1e766865-ffb5-415a-baa2-3d106920d41b', '11111111-1111-4111-8111-111111111111', (select id from public.squads where name = 'CCC'), 'Muster the Banner', 'barracks', 'active', date '2027-01-01', date '2027-01-31'),
  ('e048b161-7f22-476e-9675-19860933665e', '11111111-1111-4111-8111-111111111111', (select id from public.squads where name = 'RBM'), 'Muster the Banner', 'barracks', 'active', date '2027-01-01', date '2027-01-31'),
  ('13131313-1313-4131-8131-131313131311', '11111111-1111-4111-8111-111111111111', null, 'Saffron''s Ledger', 'campaign', 'active', date '2027-01-01', date '2027-04-22'),
  ('13131313-1313-4131-8131-131313131312', '11111111-1111-4111-8111-111111111111', null, 'Old Harbor', 'campaign', 'archived', date '2026-12-01', date '2026-12-31'),
  ('13131313-1313-4131-8131-131313131313', '11111111-1111-4111-8111-111111111111', null, 'Manual Contract', 'contract', 'active', date '2027-01-01', date '2027-01-31');

insert into public.objectives (id, mission_id, title, target_value, current_value, unit) values
  ('2cd165db-f79a-4dac-a527-c3cec262fd62', '7c6adc7c-97e8-4081-875e-07dcb195c101', 'Workouts logged', 45, 0, 'workouts'),
  ('33759aae-7289-4f32-aa74-27a237bc3a53', '8cc89e10-beeb-4c92-89f3-8f5010aa8792', 'Goal logs', 80, 0, 'goal logs'),
  ('6f5cdb2a-d55a-47de-b229-76d98e46517f', '1e766865-ffb5-415a-baa2-3d106920d41b', 'Weekly check-ins', 12, 0, 'check-ins'),
  ('625764ee-b618-4817-90cd-c317cba1a49a', 'e048b161-7f22-476e-9675-19860933665e', 'Weekly check-ins', 15, 0, 'check-ins'),
  ('13131313-1313-4131-8131-131313131314', '13131313-1313-4131-8131-131313131311', 'Ledger', 10, 0, 'marks'),
  ('13131313-1313-4131-8131-131313131315', '13131313-1313-4131-8131-131313131312', 'Old', 5, 0, 'marks'),
  ('13131313-1313-4131-8131-131313131316', '13131313-1313-4131-8131-131313131313', 'Manual', 9, 0, 'marks');

select set_config('emc.progression_write', 'on', false);
update public.objectives set current_value = 3 where id = '13131313-1313-4131-8131-131313131314';
update public.objectives set current_value = 2 where id = '13131313-1313-4131-8131-131313131315';
select set_config('emc.progression_write', 'off', false);

select public.seed_january_mission_progress_mappings();
select public.capture_mission_progress_baseline(id) from public.mission_progress_mappings;

update public.mission_progress_mappings
set excluded_squad_ids = array['12121212-1212-4121-8121-121212121211']::uuid[]
where mission_id in (
  '7c6adc7c-97e8-4081-875e-07dcb195c101',
  '8cc89e10-beeb-4c92-89f3-8f5010aa8792'
);

alter table public.workout_logs disable trigger workout_logs_protect;
alter table public.goal_logs disable trigger goal_logs_protect;

-- Boundary and source isolation
insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded)
select id, date '2026-12-31', 'custom', 'Walk', true, 'custom', 'none', 0 from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded)
select id, date '2027-01-01', 'custom', 'Walk', true, 'custom', 'none', 0 from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded, bad_day)
select id, date '2027-01-01', 'custom', 'Minimum', true, 'custom', 'none', 0, true from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5';
insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded)
select id, date '2027-01-31', 'lifting', 'Lift', true, 'lifting', 'pending', 0 from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded)
select id, date '2027-02-01', 'custom', 'Walk', true, 'custom', 'none', 0 from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded)
select id, date '2027-01-10', 'custom', 'Test', true, 'custom', 'none', 0 from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6';

insert into public.goals (id, character_id, category, title, cmart_clear, cmart_measurable, cmart_attainable, cmart_relevant, cmart_timed)
select '14141414-1414-4141-8141-141414141411', id, 'intelligence', 'Read', true, true, true, true, true from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
insert into public.goals (id, character_id, category, title, cmart_clear, cmart_measurable, cmart_attainable, cmart_relevant, cmart_timed)
select '14141414-1414-4141-8141-141414141412', id, 'wisdom', 'Pause', true, true, true, true, true from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
insert into public.goals (id, character_id, category, title)
select '14141414-1414-4141-8141-141414141413', id, 'charisma', 'Call' from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
insert into public.goals (id, character_id, category, title)
select '14141414-1414-4141-8141-141414141414', id, 'constitution', 'Sleep' from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

insert into public.goal_logs (goal_id, character_id, completed_on, status, points_awarded)
select '14141414-1414-4141-8141-141414141411', character_id, date '2026-12-31', 'none', 0 from public.goals where id = '14141414-1414-4141-8141-141414141411';
insert into public.goal_logs (goal_id, character_id, completed_on, status, points_awarded)
select id, character_id, date '2027-01-01', 'awarded', 1 from public.goals where id = '14141414-1414-4141-8141-141414141411';
insert into public.goal_logs (goal_id, character_id, completed_on, status, points_awarded)
select id, character_id, date '2027-01-02', 'pending', 0 from public.goals where id = '14141414-1414-4141-8141-141414141412';
insert into public.goal_logs (goal_id, character_id, completed_on, status, points_awarded)
select id, character_id, date '2027-01-03', 'bonus', 0 from public.goals where id = '14141414-1414-4141-8141-141414141413';
insert into public.goal_logs (goal_id, character_id, completed_on, status, points_awarded)
select id, character_id, date '2027-01-31', 'none', 0 from public.goals where id = '14141414-1414-4141-8141-141414141414';
insert into public.goal_logs (goal_id, character_id, completed_on, status, points_awarded)
select id, character_id, date '2027-02-01', 'none', 0 from public.goals where id = '14141414-1414-4141-8141-141414141414';

-- Check-ins: December submit, January submit, staff Saturday, overlap, wrong squad, no squad
insert into public.weekly_checkins (guild_id, character_id, squad_id, week_start, workouts, score, created_at)
select guild_id, id, squad_id, date '2026-12-28', 3, 1, timestamptz '2026-12-31 23:30:00 America/Denver'
from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';

-- A January 1 submit for the week of December 28 uses Friday January 1 and counts.
insert into public.weekly_checkins (guild_id, character_id, squad_id, week_start, workouts, score, created_at)
select guild_id, id, squad_id, date '2026-12-28', 3, 1, timestamptz '2027-01-01 00:30:00 America/Denver'
from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

insert into public.weekly_checkins (guild_id, character_id, squad_id, week_start, workouts, score, created_at)
select guild_id, id, squad_id, date '2027-01-04', 3, 1, timestamptz '2027-01-08 12:00:00 America/Denver'
from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';

insert into public.weekly_checkins (guild_id, character_id, squad_id, week_start, workouts, score, created_at)
select guild_id, id, squad_id, date '2027-01-02', 2, 1, timestamptz '2027-01-03 12:00:00 America/Denver'
from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';

insert into public.weekly_checkins (guild_id, character_id, squad_id, week_start, workouts, score, created_at)
select guild_id, id, squad_id, date '2027-01-04', 3, 1, timestamptz '2027-01-01 00:30:00 America/Denver'
from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';

insert into public.weekly_checkins (guild_id, character_id, squad_id, week_start, workouts, score, created_at)
select guild_id, id, squad_id, date '2027-01-30', 1, 0, timestamptz '2027-01-31 18:00:00 America/Denver'
from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';

insert into public.weekly_checkins (guild_id, character_id, squad_id, week_start, workouts, score, created_at)
select guild_id, id, null, date '2027-01-11', 3, 1, timestamptz '2027-01-15 12:00:00 America/Denver'
from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5';

alter table public.workout_logs enable trigger workout_logs_protect;
alter table public.goal_logs enable trigger goal_logs_protect;

select public.reconcile_mission_progress();
select public.reconcile_mission_progress();

do $$
declare
  v_workouts int;
  v_goals int;
  v_ccc int;
  v_rbm int;
begin
  select current_value into v_workouts from public.objectives where id = '2cd165db-f79a-4dac-a527-c3cec262fd62';
  select current_value into v_goals from public.objectives where id = '33759aae-7289-4f32-aa74-27a237bc3a53';
  select current_value into v_ccc from public.objectives where id = '6f5cdb2a-d55a-47de-b229-76d98e46517f';
  select current_value into v_rbm from public.objectives where id = '625764ee-b618-4817-90cd-c317cba1a49a';

  -- Jan 1 CCC, Jan 1 unsquadded bad-day, Jan 31 RBM. Dec 31, Feb 1, and TEST squad omitted.
  if v_workouts <> 3 then
    raise exception 'workout mission is %, expected 3', v_workouts;
  end if;
  -- four January goal categories; Dec 31 and Feb 1 omitted
  if v_goals <> 4 then
    raise exception 'goal mission is %, expected 4', v_goals;
  end if;
  -- CCC: Dec 28 submitted in December does not count; Harbor A submitted that week on Jan 1;
  -- Jan 4 player week counts; overlapping staff week of Jan 2 does not add a second credit.
  if v_ccc <> 2 then
    raise exception 'CCC check-ins are %, expected 2', v_ccc;
  end if;
  -- RBM: Jan 4 player week and Jan 30 staff week
  if v_rbm <> 2 then
    raise exception 'RBM check-ins are %, expected 2', v_rbm;
  end if;
  if (select current_value from public.objectives where id = '13131313-1313-4131-8131-131313131314') <> 3 then
    raise exception 'Saffron''s Ledger changed';
  end if;
  if (select current_value from public.objectives where id = '13131313-1313-4131-8131-131313131315') <> 2 then
    raise exception 'archived mission changed';
  end if;
end $$;

-- Status and award updates do not add credit. Repeated client ids do not either.
alter table public.workout_logs disable trigger workout_logs_protect;
update public.workout_logs set notes = 'still one' where date = date '2027-01-01' and exercise = 'Walk';
update public.workout_logs set status = 'awarded', points_awarded = 1
where date = date '2027-01-31' and award_track = 'lifting';
alter table public.workout_logs enable trigger workout_logs_protect;

do $$
begin
  if (select current_value from public.objectives where id = '2cd165db-f79a-4dac-a527-c3cec262fd62') <> 3 then
    raise exception 'status update changed workout progress';
  end if;
end $$;

-- Manual baseline overlap
select set_config('emc.progression_write', 'on', false);
update public.objectives set current_value = 2 where id = '13131313-1313-4131-8131-131313131316';
select set_config('emc.progression_write', 'off', false);

insert into public.mission_progress_mappings (objective_id, mission_id, source_type, enabled)
values (
  '13131313-1313-4131-8131-131313131316',
  '13131313-1313-4131-8131-131313131313',
  'workout_logs',
  true
);
-- Capture after setting current_value to 2, with one extra January workout already counted? Manual contract uses workout_logs too.
-- Isolate by capturing now: current is 2, automatic matching workouts are the same company workouts.
select public.capture_mission_progress_baseline(id)
from public.mission_progress_mappings
where objective_id = '13131313-1313-4131-8131-131313131316';
select public.reconcile_mission_progress();

do $$
declare
  v_base int;
  v_current int;
begin
  select manual_baseline into v_base from public.mission_progress_mappings
  where objective_id = '13131313-1313-4131-8131-131313131316';
  if v_base <> 2 then
    raise exception 'baseline is %, expected 2', v_base;
  end if;
  perform public.capture_mission_progress_baseline((
    select id from public.mission_progress_mappings
    where objective_id = '13131313-1313-4131-8131-131313131316'
  ));
  select manual_baseline into v_base from public.mission_progress_mappings
  where objective_id = '13131313-1313-4131-8131-131313131316';
  if v_base <> 2 then
    raise exception 'rerun recaptured baseline';
  end if;
  select current_value into v_current from public.objectives where id = '13131313-1313-4131-8131-131313131316';
  if v_current < 2 then
    raise exception 'overlap dropped below baseline';
  end if;
end $$;

-- Manual RPC blocked for mapped objectives; unmapped still works.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', false);
set role authenticated;
do $$
begin
  begin
    perform public.log_objective_progress('2cd165db-f79a-4dac-a527-c3cec262fd62', 1, null);
    raise exception 'mapped objective accepted manual progress';
  exception
    when others then
      if sqlerrm ilike '%mapped objective accepted%' then raise; end if;
  end;
end $$;
reset role;

-- Combined activity + mapped objective saves the workout and does not add a second manual count.
alter table public.workout_logs disable trigger workout_logs_protect;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', false);
set role authenticated;
select public.log_activity(
  'workout',
  jsonb_build_object(
    'date', '2026-12-30',
    'exercise', 'Today',
    'type', 'custom',
    'is_custom', true,
    'objective_id', '2cd165db-f79a-4dac-a527-c3cec262fd62',
    'objective_amount', 1
  )
);
reset role;
alter table public.workout_logs enable trigger workout_logs_protect;

do $$
begin
  if not exists (
    select 1 from public.workout_logs w
    join public.characters c on c.id = w.character_id
    where c.user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1' and w.exercise = 'Today'
  ) then
    raise exception 'combined call did not save the workout';
  end if;
  -- 2026-12-30 is outside the January window, so mission total stays 3.
  if (select current_value from public.objectives where id = '2cd165db-f79a-4dac-a527-c3cec262fd62') <> 3 then
    raise exception 'combined call changed January workout total';
  end if;
end $$;

-- Unmapped mission still accepts manual progress.
insert into public.missions (id, guild_id, title, type, status, start_date, end_date)
values ('13131313-1313-4131-8131-131313131317', '11111111-1111-4111-8111-111111111111', 'Open Contract', 'contract', 'active', date '2026-12-01', date '2027-01-31');
insert into public.objectives (id, mission_id, title, target_value, current_value)
values ('13131313-1313-4131-8131-131313131318', '13131313-1313-4131-8131-131313131317', 'Open', 4, 0);

select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', false);
set role authenticated;
select public.log_objective_progress('13131313-1313-4131-8131-131313131318', 1, 'note');
reset role;

do $$
begin
  if (select current_value from public.objectives where id = '13131313-1313-4131-8131-131313131318') <> 1 then
    raise exception 'unmapped mission rejected manual progress';
  end if;
end $$;

-- Forced tracking failure still saves the log; reconcile repairs it.
alter table public.workout_logs disable trigger workout_logs_protect;
alter table public.goal_logs disable trigger goal_logs_protect;
select set_config('emc.mission_progress_force_fail', 'on', false);
insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded)
select id, date '2027-01-20', 'custom', 'Forced', true, 'custom', 'none', 0 from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
insert into public.goal_logs (goal_id, character_id, completed_on, status, points_awarded)
select id, character_id, date '2027-01-20', 'none', 0 from public.goals where id = '14141414-1414-4141-8141-141414141411';
insert into public.weekly_checkins (guild_id, character_id, squad_id, week_start, workouts, score, created_at)
select guild_id, id, squad_id, date '2027-01-18', 3, 1, timestamptz '2027-01-22 12:00:00 America/Denver'
from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
select set_config('emc.mission_progress_force_fail', 'off', false);
alter table public.workout_logs enable trigger workout_logs_protect;
alter table public.goal_logs enable trigger goal_logs_protect;

do $$
begin
  if not exists (select 1 from public.workout_logs where exercise = 'Forced') then
    raise exception 'forced failure lost the workout';
  end if;
  if (select current_value from public.objectives where id = '2cd165db-f79a-4dac-a527-c3cec262fd62') <> 3 then
    raise exception 'forced failure still changed workout progress';
  end if;
end $$;

select public.reconcile_mission_progress();

do $$
begin
  if (select current_value from public.objectives where id = '2cd165db-f79a-4dac-a527-c3cec262fd62') <> 4 then
    raise exception 'reconcile did not repair workout credit';
  end if;
  if (select current_value from public.objectives where id = '33759aae-7289-4f32-aa74-27a237bc3a53') <> 5 then
    raise exception 'reconcile did not repair goal credit';
  end if;
  if (select current_value from public.objectives where id = '6f5cdb2a-d55a-47de-b229-76d98e46517f') <> 3 then
    raise exception 'reconcile did not repair check-in credit';
  end if;
end $$;

-- Goal delete and character delete succeed and reconcile.
delete from public.goals where id = '14141414-1414-4141-8141-141414141414';
do $$
begin
  if (select current_value from public.objectives where id = '33759aae-7289-4f32-aa74-27a237bc3a53') <> 4 then
    raise exception 'goal delete did not remove credit';
  end if;
end $$;

select set_config('emc.ledger_purge', 'on', false);
delete from public.downtime_ledger
where character_id in (select id from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5');
select set_config('emc.ledger_purge', 'off', false);
delete from public.award_audit
where actor_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5'
   or character_id in (select id from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5');
delete from auth.users where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5';
do $$
begin
  if (select current_value from public.objectives where id = '2cd165db-f79a-4dac-a527-c3cec262fd62') <> 3 then
    raise exception 'character delete did not remove unsquadded workout credit';
  end if;
end $$;

-- Assigned objective
alter table public.objectives disable trigger objectives_protect_progress;
update public.objectives set assigned_to = (select id from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')
where id = '2cd165db-f79a-4dac-a527-c3cec262fd62';
alter table public.objectives enable trigger objectives_protect_progress;
select public.reconcile_mission_progress();

-- Wrong company character
insert into public.guilds (id, name, slug) values ('15151515-1515-4151-8151-151515151511', 'Other Company', 'other-co');
insert into auth.users (id, email) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8', 'other-co@example.test');
select set_config('emc.character_create', 'on', false);
insert into public.characters (
  id, user_id, guild_id, name, species, profession, profession_tool, profession_skill, origin_word,
  strength, dexterity, constitution, intelligence, wisdom, charisma
) values (
  '16161616-1616-4161-8161-161616161611',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8',
  '15151515-1515-4151-8151-151515151511',
  'Outsider', 'human', 'Smith', 'smith', 'athletics', 'Oak',
  10, 9, 8, 8, 8, 8
);
select set_config('emc.character_create', 'off', false);
alter table public.workout_logs disable trigger workout_logs_protect;
insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded)
values ('16161616-1616-4161-8161-161616161611', date '2027-01-12', 'custom', 'Away', true, 'custom', 'none', 0);
alter table public.workout_logs enable trigger workout_logs_protect;

do $$
begin
  if exists (
    select 1 from public.mission_progress_entries
    where character_id = '16161616-1616-4161-8161-161616161611'
  ) then
    raise exception 'wrong company workout was credited';
  end if;
end $$;

-- Permissions
do $$
begin
  if has_table_privilege('authenticated', 'public.mission_progress_mappings', 'insert')
     or has_table_privilege('authenticated', 'public.mission_progress_entries', 'insert')
     or has_table_privilege('anon', 'public.mission_progress_mappings', 'select')
  then
    raise exception 'mapping writes are open';
  end if;
  if has_function_privilege('authenticated', 'public.reconcile_mission_progress()', 'execute') then
    raise exception 'authenticated can run internal reconcile';
  end if;
  if not has_function_privilege('authenticated', 'public.log_objective_progress(uuid,integer,text)', 'execute') then
    raise exception 'manual progress grant changed';
  end if;
  if not has_function_privilege('authenticated', 'public.staff_reconcile_mission_progress()', 'execute') then
    raise exception 'staff reconcile is not granted';
  end if;
end $$;

select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', false);
set role authenticated;
do $$
begin
  begin
    insert into public.mission_progress_mappings (objective_id, mission_id, source_type)
    values ('13131313-1313-4131-8131-131313131318', '13131313-1313-4131-8131-131313131317', 'workout_logs');
    raise exception 'player inserted a mapping';
  exception
    when insufficient_privilege then null;
    when others then
      if sqlerrm ilike '%player inserted%' then raise; end if;
  end;
  begin
    perform public.staff_reconcile_mission_progress();
    raise exception 'player ran staff reconcile';
  exception
    when others then
      if sqlerrm ilike '%player ran staff%' then raise; end if;
  end;
end $$;
reset role;

-- Concurrent inserts both count.
create extension if not exists dblink;
alter table public.workout_logs disable trigger workout_logs_protect;
select dblink_connect('race_a', 'dbname=' || current_database());
select dblink_connect('race_b', 'dbname=' || current_database());
select dblink_send_query(
  'race_a',
  $$insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded)
    select id, date '2027-01-21', 'custom', 'Race A', true, 'custom', 'none', 0
    from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'$$
);
select dblink_send_query(
  'race_b',
  $$insert into public.workout_logs (character_id, date, type, exercise, is_custom, award_track, status, points_awarded)
    select id, date '2027-01-21', 'custom', 'Race B', true, 'custom', 'none', 0
    from public.characters where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'$$
);
select * from dblink_get_result('race_a') as t(x text);
select * from dblink_get_result('race_a') as t(x text);
select * from dblink_get_result('race_b') as t(x text);
select * from dblink_get_result('race_b') as t(x text);
select dblink_disconnect('race_a');
select dblink_disconnect('race_b');
alter table public.workout_logs enable trigger workout_logs_protect;

-- Assigned objective: only Harbor A workouts remain eligible among remaining company logs.
-- Harbor A still has Jan 1, Jan 20, Jan 21 x2. Harbor B Jan 31 is a different character.
do $$
declare
  v_count int;
begin
  select current_value into v_count from public.objectives where id = '2cd165db-f79a-4dac-a527-c3cec262fd62';
  if v_count < 4 then
    raise exception 'assigned objective lost Harbor A credit, value %', v_count;
  end if;
end $$;

-- Cleanup synthetic users. Missions can stay; later tests do not depend on these totals.
update public.objectives set assigned_to = null
where assigned_to in (select id from public.characters where user_id::text like 'aaaaaaaa-aaaa-4aaa-8aaa-%');
select set_config('emc.ledger_purge', 'on', false);
delete from public.downtime_ledger
where character_id in (
  select id from public.characters
  where user_id in (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8'
  )
);
select set_config('emc.ledger_purge', 'off', false);
delete from public.award_audit
where actor_id in (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8'
);
delete from auth.users
where id in (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8'
);
