-- Downtime awards from attendance and mental or social goal logs.
-- Disposable database only. Does not change Growth.

insert into auth.users (id, email) values
  ('99999999-9999-4999-8999-999999999981', 'earn-player@example.test');

select set_config('request.jwt.claim.sub', '99999999-9999-4999-8999-999999999981', false);
set role authenticated;
select public.create_character('Earn', 'Player', 'Smith', 'smith', 'athletics', 'human', 10, 9, 8, 8, 8, 8);
reset role;

do $$
declare
  v_character uuid;
  v_guild uuid;
  v_goal uuid;
  v_con uuid;
  v_session uuid;
  v_growth int;
begin
  perform set_config('emc.award_today', '2027-01-10', false);
  select id, guild_id into v_character, v_guild from public.characters where user_id = '99999999-9999-4999-8999-999999999981';
  select count(*) into v_growth from public.attribute_point_ledger where character_id = v_character;

  insert into public.goals (character_id, category, title, cmart_clear, cmart_measurable, cmart_attainable, cmart_relevant, cmart_timed)
  values (v_character, 'wisdom', 'Pause', true, true, true, true, true)
  returning id into v_goal;
  insert into public.goals (character_id, category, title) values (v_character, 'constitution', 'Sleep') returning id into v_con;

  insert into public.goal_logs (goal_id, character_id, completed_on, status, points_awarded)
  values
    (v_goal, v_character, date '2026-12-31', 'none', 0),
    (v_goal, v_character, date '2027-01-05', 'none', 0),
    (v_goal, v_character, date '2027-01-06', 'none', 0),
    (v_goal, v_character, date '2027-01-07', 'none', 0),
    (v_con, v_character, date '2027-01-05', 'none', 0);

  insert into public.sessions (guild_id, title, session_date)
  values (v_guild, 'Old session', date '2026-12-20')
  returning id into v_session;
  insert into public.session_attendance (session_id, character_id, award_status)
  values (v_session, v_character, 'none');

  insert into public.sessions (guild_id, title, session_date)
  values (v_guild, 'Open session', date '2027-01-09')
  returning id into v_session;
  insert into public.session_attendance (session_id, character_id, award_status)
  values (v_session, v_character, 'none');

  perform set_config('emc.downtime_sync', 'on', true);
  perform public.sync_downtime_awards(v_character);
  perform public.sync_downtime_awards(v_character);
  perform set_config('emc.downtime_sync', 'off', true);

  if public.downtime_balance(v_character) <> 3 then
    raise exception 'expected 1 session and 2 capped goal logs, got %', public.downtime_balance(v_character);
  end if;
  if (select count(*) from public.attribute_point_ledger where character_id = v_character) <> v_growth then
    raise exception 'downtime awards changed Growth';
  end if;
end $$;

select set_config('emc.ledger_purge', 'on', false);
delete from public.downtime_ledger
where character_id in (select id from public.characters where user_id = '99999999-9999-4999-8999-999999999981');
select set_config('emc.ledger_purge', 'off', false);
delete from auth.users where id = '99999999-9999-4999-8999-999999999981';
