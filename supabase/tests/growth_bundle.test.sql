-- Launch gate, caps, seal, medals, check-in week, and privacy.
-- Disposable database only. The award clock is a postgres-session setting.
-- Earlier tests move cohort_start. Put it back so week numbers match the migration.

update public.scoring_config
set cohort_start = date '2027-01-02'
where id = 1;

insert into auth.users (id, email) values
  ('77777777-7777-4777-8777-777777777771', 'growth-player@example.test'),
  ('77777777-7777-4777-8777-777777777772', 'growth-mate@example.test'),
  ('77777777-7777-4777-8777-777777777773', 'growth-dm@example.test'),
  ('77777777-7777-4777-8777-777777777774', 'growth-established@example.test');

select set_config('emc.profile_admin', 'on', false);
update public.profiles set app_role = 'dm' where id = '77777777-7777-4777-8777-777777777773';
select set_config('emc.profile_admin', 'off', false);

insert into public.squads (id, guild_id, name)
values (
  '77777777-7777-4777-8777-777777777781',
  '11111111-1111-4111-8111-111111111111',
  'Growth Squad'
);

select set_config('emc.character_create', 'on', false);
insert into public.characters (id, user_id, guild_id, squad_id, name) values
  ('77777777-7777-4777-8777-777777777791', '77777777-7777-4777-8777-777777777771', '11111111-1111-4111-8111-111111111111', '77777777-7777-4777-8777-777777777781', 'Growth Player'),
  ('77777777-7777-4777-8777-777777777792', '77777777-7777-4777-8777-777777777772', '11111111-1111-4111-8111-111111111111', '77777777-7777-4777-8777-777777777781', 'Growth Mate'),
  ('77777777-7777-4777-8777-777777777793', '77777777-7777-4777-8777-777777777773', '11111111-1111-4111-8111-111111111111', '77777777-7777-4777-8777-777777777781', 'Growth DM');
insert into public.characters (id, user_id, guild_id, squad_id, name, class, level) values
  ('77777777-7777-4777-8777-777777777794', '77777777-7777-4777-8777-777777777774', '11111111-1111-4111-8111-111111111111', '77777777-7777-4777-8777-777777777781', 'Growth Established', 'Fighter', 2);
select set_config('emc.character_create', 'off', false);

insert into public.sessions (id, guild_id, squad_id, title, session_date)
values (
  '77777777-7777-4777-8777-7777777777a1',
  '11111111-1111-4111-8111-111111111111',
  '77777777-7777-4777-8777-777777777781',
  'Growth table',
  date '2027-01-09'
);

-- Practice rows that mimic the pre-launch pending logs. They must stay byte-for-byte.
insert into public.goals (id, character_id, category, title)
values (
  '77777777-7777-4777-8777-7777777777c1',
  '77777777-7777-4777-8777-777777777791',
  'charisma',
  'Practice goal'
);
select set_config('emc.award_today', '2027-01-10', false);
select set_config('emc.progression_write', 'on', false);
insert into public.workout_logs (id, character_id, date, type, exercise, status, points_awarded)
values (
  '77777777-7777-4777-8777-7777777777b1',
  '77777777-7777-4777-8777-777777777791',
  date '2026-12-31',
  'practice',
  'Practice workout',
  'pending',
  0
);
insert into public.goal_logs (id, goal_id, character_id, completed_on, status, points_awarded)
values (
  '77777777-7777-4777-8777-7777777777b2',
  '77777777-7777-4777-8777-7777777777c1',
  '77777777-7777-4777-8777-777777777791',
  date '2026-12-31',
  'pending',
  0
);
select set_config('emc.progression_write', 'off', false);

do $$
declare
  v_before jsonb;
  v_after jsonb;
  v_awarded int;
  v_workout uuid;
  v_points int;
  v_cap int;
  v_free int;
  v_status text;
  v_week date;
  v_score int;
  v_id uuid;
  v_seen int;
begin
  select to_jsonb(w) into v_before from public.workout_logs w where w.id = '77777777-7777-4777-8777-7777777777b1';
  perform set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777773', true);
  perform public.approve_log('workout', '77777777-7777-4777-8777-7777777777b1');
  perform public.seal_player_growth('77777777-7777-4777-8777-777777777791');
  select to_jsonb(w) into v_after from public.workout_logs w where w.id = '77777777-7777-4777-8777-7777777777b1';
  if v_before is distinct from v_after then
    raise exception 'pre-launch workout changed';
  end if;
  select to_jsonb(g) into v_before from public.goal_logs g where g.id = '77777777-7777-4777-8777-7777777777b2';
  perform public.approve_log('goal', '77777777-7777-4777-8777-7777777777b2');
  select to_jsonb(g) into v_after from public.goal_logs g where g.id = '77777777-7777-4777-8777-7777777777b2';
  if v_before is distinct from v_after then
    raise exception 'pre-launch goal log changed';
  end if;
  if exists (
    select 1 from public.attribute_point_ledger
    where character_id = '77777777-7777-4777-8777-777777777791'
      and coalesce(public.ledger_event_date(source, source_id, created_at::date), date '2026-12-31') < date '2027-01-01'
  ) then
    raise exception 'a pre-launch date produced a ledger row';
  end if;

  insert into public.workout_logs (id, character_id, date, type, exercise, status, points_awarded, created_at)
  values (
    '77777777-7777-4777-8777-7777777777b3',
    '77777777-7777-4777-8777-777777777791',
    date '2027-01-01',
    'custom',
    'New year',
    'none',
    0,
    timestamptz '2027-01-02 18:00:00+00'
  );
  perform set_config('emc.internal_award', 'on', true);
  v_awarded := public.award_attribute_points(
    '77777777-7777-4777-8777-777777777791',
    'workout',
    '77777777-7777-4777-8777-7777777777b3',
    date '2027-01-01',
    'New year'
  );
  perform set_config('emc.internal_award', 'off', true);
  if v_awarded <> 0 then
    raise exception 'a non-member earned Growth';
  end if;
  if (select status from public.workout_logs where id = '77777777-7777-4777-8777-7777777777b3') is distinct from 'none' then
    raise exception 'a non-member log was updated';
  end if;

  perform set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777773', true);
  perform public.enroll_cohort_member(
    'c0c0c0c0-c0c0-40c0-80c0-c0c0c0c0c0c1',
    '77777777-7777-4777-8777-777777777791'
  );
  if public.enroll_first_time_recruits(
    'c0c0c0c0-c0c0-40c0-80c0-c0c0c0c0c0c1',
    array[
      '77777777-7777-4777-8777-777777777791',
      '77777777-7777-4777-8777-777777777794'
    ]::uuid[]
  ) <> 0 then
    raise exception 'a test account or established player was bulk-enrolled into the First Cohort';
  end if;
  begin
    perform public.enroll_cohort_member(
      'c0c0c0c0-c0c0-40c0-80c0-c0c0c0c0c0c1',
      '77777777-7777-4777-8777-777777777794'
    );
    raise exception 'an established player joined the First Cohort';
  exception
    when others then
      if sqlerrm ilike '%an established player joined the First Cohort%' then raise; end if;
      if sqlerrm not ilike '%later cohort%' then raise; end if;
  end;
  perform set_config('emc.internal_award', 'on', true);
  v_awarded := public.award_attribute_points(
    '77777777-7777-4777-8777-777777777791',
    'workout',
    '77777777-7777-4777-8777-7777777777b3',
    date '2027-01-01',
    'New year'
  );
  perform set_config('emc.internal_award', 'off', true);
  if v_awarded <> 1 then
    raise exception 'a member Jan 1 workout should earn 1, got %', v_awarded;
  end if;
  if (select count(*) from public.attribute_point_ledger where source = 'dedication' and source_id = '77777777-7777-4777-8777-7777777777b3' and points_awarded = 1 and counts_toward_cap = false) <> 1 then
    raise exception 'January 1 did not add an extra award outside the cap';
  end if;
  select coalesce(sum(points_awarded), 0) into v_cap
  from public.attribute_point_ledger
  where character_id = '77777777-7777-4777-8777-777777777791'
    and counts_toward_cap
    and reversed_at is null
    and points_awarded > 0;
  if v_cap <> 1 then
    raise exception 'the extra award counted toward the cap, cap sum %', v_cap;
  end if;

  -- The Jan 1 workout already used 1 physical slot in the Jan 2 week.
  -- Pool cap is 2, so one more physical fills that pool and the next physical earns 0.
  insert into public.workout_logs (character_id, date, type, exercise, status, points_awarded)
  values (
    '77777777-7777-4777-8777-777777777791', date '2027-01-06', 'custom', 'Second physical', 'none', 0
  ) returning id into v_workout;
  perform set_config('emc.internal_award', 'on', true);
  v_awarded := public.award_attribute_points(
    '77777777-7777-4777-8777-777777777791', 'workout', v_workout, date '2027-01-06', 'Second physical'
  );
  perform set_config('emc.internal_award', 'off', true);
  if v_awarded <> 1 then
    raise exception 'second physical awarded %', v_awarded;
  end if;
  insert into public.workout_logs (character_id, date, type, exercise, status, points_awarded)
  values (
    '77777777-7777-4777-8777-777777777791', date '2027-01-06', 'custom', 'Third physical', 'none', 0
  ) returning id into v_workout;
  perform set_config('emc.internal_award', 'on', true);
  v_awarded := public.award_attribute_points(
    '77777777-7777-4777-8777-777777777791', 'workout', v_workout, date '2027-01-06', 'Third physical'
  );
  perform set_config('emc.internal_award', 'off', true);
  if v_awarded <> 0 then
    raise exception 'a third physical log in the week should earn 0, got %', v_awarded;
  end if;
  for i in 1..2 loop
    insert into public.workout_logs (character_id, date, type, exercise, status, points_awarded, bank_pool)
    values (
      '77777777-7777-4777-8777-777777777791', date '2027-01-06', 'custom', 'Sleep ' || i, 'none', 0, 'constitution'
    ) returning id into v_workout;
    perform set_config('emc.internal_award', 'on', true);
    v_awarded := public.award_attribute_points(
      '77777777-7777-4777-8777-777777777791', 'workout', v_workout, date '2027-01-06', 'Sleep'
    );
    perform set_config('emc.internal_award', 'off', true);
    if v_awarded <> 1 then
      raise exception 'constitution slot % awarded %', i, v_awarded;
    end if;
  end loop;
  insert into public.workout_logs (character_id, date, type, exercise, status, points_awarded, bank_pool)
  values (
    '77777777-7777-4777-8777-777777777791', date '2027-01-06', 'custom', 'Weekly full', 'none', 0, 'constitution'
  ) returning id into v_workout;
  perform set_config('emc.internal_award', 'on', true);
  v_awarded := public.award_attribute_points(
    '77777777-7777-4777-8777-777777777791', 'workout', v_workout, date '2027-01-06', 'Weekly full'
  );
  perform set_config('emc.internal_award', 'off', true);
  if v_awarded <> 0 then
    raise exception 'the week cap of 4 should stop the next log, got %', v_awarded;
  end if;

  insert into public.session_attendance (session_id, character_id, award_status)
  values ('77777777-7777-4777-8777-7777777777a1', '77777777-7777-4777-8777-777777777791', 'none')
  returning id into v_id;
  -- Session is Jan 9, inside the Jan 10 clock and the 21 day window.
  perform set_config('emc.award_today', '2027-01-10', true);
  perform set_config('emc.internal_award', 'on', true);
  v_awarded := public.award_attribute_points(
    '77777777-7777-4777-8777-777777777791', 'attendance', v_id, date '2027-01-09', 'Attendance'
  );
  perform set_config('emc.internal_award', 'off', true);
  if v_awarded <> 2 then
    raise exception 'attendance should earn 2, got %', v_awarded;
  end if;
  select free_points into v_free from public.characters where id = '77777777-7777-4777-8777-777777777791';
  if v_free < 2 then
    raise exception 'attendance did not land in the free bank';
  end if;

  perform set_config('emc.award_today', '2027-02-01', true);
  insert into public.workout_logs (character_id, date, type, exercise, status, points_awarded)
  values (
    '77777777-7777-4777-8777-777777777791', date '2027-01-10', 'custom', 'Too old', 'none', 0
  ) returning id into v_workout;
  perform set_config('emc.internal_award', 'on', true);
  v_awarded := public.award_attribute_points(
    '77777777-7777-4777-8777-777777777791', 'workout', v_workout, date '2027-01-10', 'Too old'
  );
  perform set_config('emc.internal_award', 'off', true);
  if v_awarded <> 0 or (select status from public.workout_logs where id = v_workout) is distinct from 'none' then
    raise exception 'a log older than 21 days should earn 0';
  end if;
  insert into public.workout_logs (character_id, date, type, exercise, status, points_awarded)
  values (
    '77777777-7777-4777-8777-777777777791', date '2027-01-11', 'custom', 'Still in window', 'none', 0
  ) returning id into v_workout;
  perform set_config('emc.internal_award', 'on', true);
  v_awarded := public.award_attribute_points(
    '77777777-7777-4777-8777-777777777791', 'workout', v_workout, date '2027-01-11', 'Still in window'
  );
  perform set_config('emc.internal_award', 'off', true);
  if v_awarded <> 1 then
    raise exception 'a log 21 days back should still earn, got %', v_awarded;
  end if;

  perform set_config('emc.award_today', '2027-01-10', true);
  select points_awarded into v_points
  from public.attribute_point_ledger
  where source = 'workout' and source_id = '77777777-7777-4777-8777-7777777777b3';
  perform set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777771', true);
  begin
    perform public.seal_player_growth('77777777-7777-4777-8777-777777777791');
    raise exception 'a player sealed Growth';
  exception
    when others then
      if sqlerrm ilike '%a player sealed Growth%' then raise; end if;
      if sqlerrm not ilike '%Staff role required%' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777773', true);
  v_awarded := public.seal_player_growth('77777777-7777-4777-8777-777777777791');
  if v_awarded < 1 then
    raise exception 'staff seal returned %', v_awarded;
  end if;
  if exists (
    select 1 from public.attribute_point_ledger
    where character_id = '77777777-7777-4777-8777-777777777791'
      and sealed_at is null and reversed_at is null and points_awarded > 0
      and public.ledger_event_date(source, source_id, created_at::date) >= date '2027-01-01'
      and public.growth_open_for(character_id, public.ledger_event_date(source, source_id, created_at::date))
  ) then
    raise exception 'an open ledger row was left unsealed';
  end if;

  select id into v_id
  from public.attribute_point_ledger
  where source = 'dedication' and source_id = '77777777-7777-4777-8777-7777777777b3';
  begin
    perform public.reverse_unsealed_growth(v_id, 'too late');
    raise exception 'sealed Growth was reversed';
  exception
    when others then
      if sqlerrm ilike '%sealed Growth was reversed%' then raise; end if;
      if sqlerrm not ilike '%fixed by hand%' and sqlerrm not ilike '%Sealed Growth%' then raise; end if;
  end;
end $$;

-- Player cannot read the hidden catalog row. Staff can.
select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777772', false);
set role authenticated;
do $$
declare
  v_seen int;
begin
  select count(*) into v_seen from public.achievements where slug = 'dedication';
  if v_seen <> 0 then
    raise exception 'a non-earner read the hidden achievement';
  end if;
  begin
    perform public.seal_squad_growth('77777777-7777-4777-8777-777777777781');
    raise exception 'a player sealed a squad';
  exception
    when others then
      if sqlerrm ilike '%a player sealed a squad%' then raise; end if;
      if sqlerrm not ilike '%Staff role required%' then raise; end if;
  end;
  begin
    perform public.pending_approvals_summary();
    raise exception 'a player read the pending summary';
  exception
    when others then
      if sqlerrm ilike '%a player read the pending summary%' then raise; end if;
      if sqlerrm not ilike '%Staff role required%' then raise; end if;
  end;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777773', false);
set role authenticated;
do $$
declare
  v_seen int;
begin
  select count(*) into v_seen from public.achievements where slug = 'dedication';
  if v_seen <> 1 then
    raise exception 'staff could not read the hidden achievement';
  end if;
end $$;
reset role;

-- Check-in: Monday key, not applicable counts as met, Friday cutoff, squad status hides answers.
select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777771', false);
set role authenticated;
do $$
declare
  v_today date := public.company_today();
  v_week date := public.activity_monday(v_today);
begin
  begin
    perform public.submit_weekly_checkin(v_week - 7, 3, 0, '', true, true, true, 'late', false, false, false, false);
    raise exception 'a closed week was filed by a player';
  exception
    when others then
      if sqlerrm ilike '%a closed week was filed by a player%' then raise; end if;
      if sqlerrm not ilike '%closed%' then raise; end if;
  end;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777773', false);
set role authenticated;
do $$
declare
  v_today date := public.company_today();
  v_week date := public.activity_monday(v_today);
  v_id uuid;
  v_stored date;
  v_score int;
  v_na boolean;
begin
  v_id := public.submit_weekly_checkin(v_week + 2, 3, 0, '', false, true, true, 'note stays private', false, true, false, false);
  select week_start, score, wis_na into v_stored, v_score, v_na
  from public.weekly_checkins where id = v_id;
  if v_stored <> v_week then
    raise exception 'week was stored as % instead of Monday %', v_stored, v_week;
  end if;
  if v_na is not true or v_score <> 2 then
    raise exception 'not applicable should count as met, score % na %', v_score, v_na;
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777771', false);
set role authenticated;
do $$
declare
  v_status jsonb;
begin
  v_status := public.squad_checkin_status();
  if (v_status->>'filed')::int < 1 then
    raise exception 'squad status did not count the file';
  end if;
  if v_status::text ilike '%note stays private%' or v_status::text ilike '%score%' or v_status ? 'wis' then
    raise exception 'squad status leaked a check-in answer';
  end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '77777777-7777-4777-8777-777777777772', false);
set role authenticated;
do $$
declare
  v_seen int;
begin
  select count(*) into v_seen
  from public.weekly_checkins
  where character_id = '77777777-7777-4777-8777-777777777791';
  if v_seen <> 0 then
    raise exception 'a squadmate read a check-in row';
  end if;
  select count(*) into v_seen
  from public.workout_logs
  where character_id = '77777777-7777-4777-8777-777777777791';
  if v_seen <> 0 then
    raise exception 'a squadmate read a workout log';
  end if;
end $$;
reset role;

-- Last goal cannot be deleted. Deleting the character still cascades.
insert into public.goals (character_id, category, title) values
  ('77777777-7777-4777-8777-777777777792', 'charisma', 'Second goal'),
  ('77777777-7777-4777-8777-777777777792', 'constitution', 'Keep one');

do $$
begin
  delete from public.goals
  where character_id = '77777777-7777-4777-8777-777777777792' and category = 'charisma';
  begin
    delete from public.goals where character_id = '77777777-7777-4777-8777-777777777792';
    raise exception 'the last goal was deleted';
  exception
    when others then
      if sqlerrm ilike '%the last goal was deleted%' then raise; end if;
      if sqlerrm not ilike '%at least one goal%' then raise; end if;
  end;
end $$;

do $$
declare
  v_left int;
begin
  delete from public.characters where id = '77777777-7777-4777-8777-777777777792';
  select count(*) into v_left from public.goals where character_id = '77777777-7777-4777-8777-777777777792';
  if v_left <> 0 then
    raise exception 'cascade delete left goals behind';
  end if;
end $$;

-- Config numbers match the Dec 8 row.
do $$
declare
  v public.scoring_config%rowtype;
begin
  select * into v from public.scoring_config where id = 1;
  if v.weekly_point_cap <> 4 or v.pool_point_cap <> 2 or v.attendance_points <> 2
     or v.backfill_days <> 21 or v.goal_backfill_days <> 21
     or v.growth_launch_date <> date '2027-01-01'
     or v.dedication_log_by <> date '2027-01-03'
     or v.catchup_bonus <> 1
     or v.checkin_completion_growth <> 0
     or v.award_requires_approval
     or v.log_visibility <> 'staff'
     or v.share_lifting_default
  then
    raise exception 'scoring_config does not match the Dec 8 numbers';
  end if;
  if (select count(*) from public.cohort_members) <> 1 then
    raise exception 'the migration enrolled someone other than the test';
  end if;
end $$;

delete from public.sessions where id = '77777777-7777-4777-8777-7777777777a1';
delete from public.characters where user_id in (
  '77777777-7777-4777-8777-777777777771',
  '77777777-7777-4777-8777-777777777773',
  '77777777-7777-4777-8777-777777777774'
);
delete from public.squads where id = '77777777-7777-4777-8777-777777777781';
delete from public.guild_memberships where user_id in (
  '77777777-7777-4777-8777-777777777771',
  '77777777-7777-4777-8777-777777777772',
  '77777777-7777-4777-8777-777777777773',
  '77777777-7777-4777-8777-777777777774'
);
delete from public.profiles where id in (
  '77777777-7777-4777-8777-777777777771',
  '77777777-7777-4777-8777-777777777772',
  '77777777-7777-4777-8777-777777777773',
  '77777777-7777-4777-8777-777777777774'
);
delete from auth.users where id in (
  '77777777-7777-4777-8777-777777777771',
  '77777777-7777-4777-8777-777777777772',
  '77777777-7777-4777-8777-777777777773',
  '77777777-7777-4777-8777-777777777774'
);
