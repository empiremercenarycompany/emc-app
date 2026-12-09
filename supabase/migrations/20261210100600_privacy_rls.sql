-- Not applied. Squadmates can see who filed a Friday check-in, not the answers or the logs.
-- New characters and new lifting sessions default to private. Existing rows are not updated.

create or replace function public.can_read_logs(p_character_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_guild uuid;
begin
  if public.owns_character(p_character_id) then
    return true;
  end if;
  select guild_id into v_guild from public.characters where id = p_character_id;
  if v_guild is null or not public.is_member(v_guild) then
    return false;
  end if;
  return public.is_dm() or public.is_admin() or public.is_curator();
end;
$$;

comment on function public.can_read_logs(uuid) is
  'Owner, DM, admin, or curator. Squadmates and the company do not read workout logs, whatever log_visibility says.';

drop policy if exists weekly_checkins_select on public.weekly_checkins;
create policy weekly_checkins_select on public.weekly_checkins
  for select to authenticated
  using (
    public.owns_character(character_id)
    or public.is_staff()
  );

drop policy if exists goals_select on public.goals;
create policy goals_select on public.goals
  for select to authenticated
  using (
    public.owns_character(character_id)
    or exists (
      select 1 from public.characters c
      where c.id = goals.character_id
        and public.is_member(c.guild_id)
        and (public.is_dm() or public.is_admin() or public.is_curator())
    )
  );

drop policy if exists goal_logs_select on public.goal_logs;
create policy goal_logs_select on public.goal_logs
  for select to authenticated
  using (
    public.owns_character(character_id)
    or exists (
      select 1 from public.characters c
      where c.id = goal_logs.character_id
        and public.is_member(c.guild_id)
        and (public.is_dm() or public.is_admin() or public.is_curator())
    )
  );

drop policy if exists attendance_select on public.session_attendance;
create policy attendance_select on public.session_attendance
  for select to authenticated
  using (
    public.owns_character(character_id)
    or exists (
      select 1 from public.sessions s
      where s.id = session_attendance.session_id
        and public.is_member(s.guild_id)
        and (public.is_dm() or public.is_admin() or public.is_curator())
    )
  );

alter table public.characters alter column share_logs set default false;
comment on column public.characters.share_logs is
  'Kept for an explicit opt-in. New characters default to false. Logs are not readable by squadmates either way.';

alter table public.lifting_sessions alter column share_with_squad set default false;

create or replace function public.squad_checkin_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_squad uuid;
  v_week date;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select squad_id into v_squad from public.characters where user_id = auth.uid();
  v_week := public.activity_monday(public.company_today());
  if v_squad is null then
    return jsonb_build_object('squad_size', 0, 'filed', 0, 'members', '[]'::jsonb);
  end if;
  return (
    select jsonb_build_object(
      'squad_size', count(*),
      'filed', count(*) filter (where m.filed),
      'members', coalesce(jsonb_agg(jsonb_build_object('name', m.name, 'filed', m.filed) order by m.name), '[]'::jsonb)
    )
    from (
      select c.name,
        exists (
          select 1 from public.weekly_checkins k
          where k.character_id = c.id and k.week_start = v_week
        ) as filed
      from public.characters c
      where c.squad_id = v_squad
    ) m
  );
end;
$$;

revoke all on function public.can_read_logs(uuid) from public, anon;
revoke all on function public.squad_checkin_status() from public, anon;
grant execute on function public.can_read_logs(uuid) to authenticated;
grant execute on function public.squad_checkin_status() to authenticated;
