-- Not applied. Approve pending logs through the end of the chosen week, with no earlier bound
-- except the launch gate. Staff can see how much is waiting before anyone presses a button.

create or replace function public.approve_squad_muster(p_session_id uuid, p_squad_id uuid)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_day date;
  v_anchor date;
  v_week date;
  v_end date;
  v_launch date;
  v_count int := 0;
begin
  if not public.is_log_approver() then
    raise exception 'Staff role required';
  end if;
  select coalesce(session_date, public.company_today()) into v_day
  from public.sessions where id = p_session_id;
  select cohort_start, growth_launch_date into v_anchor, v_launch
  from public.scoring_config where id = 1;
  if v_day < v_anchor then
    v_week := v_anchor;
  else
    v_week := v_anchor + (((v_day - v_anchor) / 7) * 7);
  end if;
  v_end := v_week + 6;

  for v_id in
    select w.id
    from public.workout_logs w
    join public.characters c on c.id = w.character_id
    where c.squad_id = p_squad_id
      and w.status = 'pending'
      and w.date <= v_end
      and w.date >= v_launch
    order by w.date, w.created_at
  loop
    perform public.approve_log('workout', v_id);
    v_count := v_count + 1;
  end loop;

  for v_id in
    select gl.id
    from public.goal_logs gl
    join public.characters c on c.id = gl.character_id
    where c.squad_id = p_squad_id
      and gl.status = 'pending'
      and gl.completed_on <= v_end
      and gl.completed_on >= v_launch
    order by gl.completed_on, gl.created_at
  loop
    perform public.approve_log('goal', v_id);
    v_count := v_count + 1;
  end loop;

  for v_id in
    select a.id
    from public.session_attendance a
    join public.sessions s on s.id = a.session_id
    join public.characters c on c.id = a.character_id
    where a.session_id = p_session_id
      and c.squad_id = p_squad_id
      and a.award_status = 'pending'
      and coalesce(s.session_date, v_launch) >= v_launch
  loop
    perform public.approve_log('checkin', v_id);
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

create or replace function public.pending_approvals_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := public.growth_today();
  v_launch date;
begin
  if not public.is_log_approver() then
    raise exception 'Staff role required';
  end if;
  select growth_launch_date into v_launch from public.scoring_config where id = 1;
  return coalesce((
    select jsonb_agg(row_to_json(t)::jsonb order by t.squad_name)
    from (
      select
        coalesce(s.name, 'No squad') as squad_name,
        s.id as squad_id,
        count(*) filter (where p.kind = 'workout') as workouts,
        count(*) filter (where p.kind = 'goal') as goals,
        count(*) filter (where p.kind = 'attendance') as attendance,
        count(*) as waiting,
        min(p.day) as oldest,
        (v_today - min(p.day)) as oldest_days
      from (
        select w.character_id, 'workout'::text as kind, w.date as day
        from public.workout_logs w
        where w.status = 'pending' and w.date >= v_launch
        union all
        select g.character_id, 'goal', g.completed_on
        from public.goal_logs g
        where g.status = 'pending' and g.completed_on >= v_launch
        union all
        select a.character_id, 'attendance', coalesce(se.session_date, v_today)
        from public.session_attendance a
        join public.sessions se on se.id = a.session_id
        where a.award_status = 'pending' and coalesce(se.session_date, v_launch) >= v_launch
        union all
        select l.character_id,
          case l.source when 'goal' then 'goal' when 'attendance' then 'attendance' else 'workout' end,
          public.ledger_event_date(l.source, l.source_id, l.created_at::date)
        from public.attribute_point_ledger l
        where l.sealed_at is null
          and l.reversed_at is null
          and l.points_awarded > 0
          and l.source in ('workout', 'goal', 'attendance', 'dedication', 'checkin')
          and public.ledger_event_date(l.source, l.source_id, l.created_at::date) >= v_launch
      ) p
      join public.characters c on c.id = p.character_id
      join public.cohort_members m on m.character_id = c.id
        and m.cohort_id = 'c0c0c0c0-c0c0-40c0-80c0-c0c0c0c0c0c1'
      left join public.squads s on s.id = c.squad_id
      group by s.id, s.name
    ) t
  ), '[]'::jsonb);
end;
$$;

create or replace function public.muster_roster(p_squad_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_today date := public.growth_today();
  v_launch date;
  v_week date;
begin
  if not public.is_log_approver() then
    raise exception 'Staff role required';
  end if;
  select growth_launch_date into v_launch from public.scoring_config where id = 1;
  v_week := public.activity_monday(v_today);
  return coalesce((
    select jsonb_agg(row_to_json(t)::jsonb order by t.sort_empty, t.oldest_days desc nulls last, t.name)
    from (
      select
        c.id as character_id,
        c.name,
        coalesce(w.workouts, 0) as workouts,
        coalesce(w.goals, 0) as goals,
        coalesce(w.attendance, 0) as attendance,
        coalesce(w.waiting_growth, 0) as waiting_growth,
        w.oldest_days,
        (select count(*) from public.goals g where g.character_id = c.id) as goals_set,
        exists (
          select 1 from public.weekly_checkins k
          where k.character_id = c.id and k.week_start = v_week
        ) as checkin_filed,
        exists (
          select 1
          from public.character_achievements ca
          join public.achievements ac on ac.id = ca.achievement_id
          where ca.character_id = c.id
            and ac.slug = 'welcome_back'
            and ca.shout_out_at is null
        ) as welcome_back,
        (
          select ca.id
          from public.character_achievements ca
          join public.achievements ac on ac.id = ca.achievement_id
          where ca.character_id = c.id
            and ac.slug = 'welcome_back'
            and ca.shout_out_at is null
          limit 1
        ) as welcome_back_id,
        case when coalesce(w.waiting_growth, 0) = 0 and coalesce(w.pending_logs, 0) = 0 then 1 else 0 end as sort_empty
      from public.characters c
      left join lateral (
        select
          count(*) filter (where p.kind = 'workout') as workouts,
          count(*) filter (where p.kind = 'goal') as goals,
          count(*) filter (where p.kind = 'attendance') as attendance,
          coalesce(sum(p.growth), 0) as waiting_growth,
          count(*) filter (where p.pending) as pending_logs,
          (v_today - min(p.day)) as oldest_days
        from (
          select 'workout'::text as kind, wlog.date as day, 0 as growth, true as pending
          from public.workout_logs wlog
          where wlog.character_id = c.id and wlog.status = 'pending' and wlog.date >= v_launch
          union all
          select 'goal', glog.completed_on, 0, true
          from public.goal_logs glog
          where glog.character_id = c.id and glog.status = 'pending' and glog.completed_on >= v_launch
          union all
          select 'attendance', coalesce(se.session_date, v_today), 0, true
          from public.session_attendance a
          join public.sessions se on se.id = a.session_id
          where a.character_id = c.id and a.award_status = 'pending'
            and coalesce(se.session_date, v_launch) >= v_launch
          union all
          select
            case l.source when 'goal' then 'goal' when 'attendance' then 'attendance' when 'checkin' then 'attendance' else 'workout' end,
            public.ledger_event_date(l.source, l.source_id, l.created_at::date),
            l.points_awarded,
            false
          from public.attribute_point_ledger l
          where l.character_id = c.id
            and l.sealed_at is null
            and l.reversed_at is null
            and l.points_awarded > 0
            and public.ledger_event_date(l.source, l.source_id, l.created_at::date) >= v_launch
            and public.growth_open_for(c.id, public.ledger_event_date(l.source, l.source_id, l.created_at::date))
        ) p
      ) w on true
      where c.squad_id = p_squad_id
    ) t
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.approve_squad_muster(uuid, uuid) from public, anon;
revoke all on function public.pending_approvals_summary() from public, anon;
revoke all on function public.muster_roster(uuid) from public, anon;
grant execute on function public.approve_squad_muster(uuid, uuid) to authenticated;
grant execute on function public.pending_approvals_summary() to authenticated;
grant execute on function public.muster_roster(uuid) to authenticated;
