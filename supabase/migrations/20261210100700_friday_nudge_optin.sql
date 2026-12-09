-- Not applied. Opt-in for a Friday check-in reminder, and a send log so a retry cannot mail twice.
-- Nothing in this file sends mail. The route stays off until FRIDAY_NUDGE_ENABLED is true
-- and John has approved the wording.

alter table public.player_intake
  add column if not exists friday_nudge boolean not null default false;

create table if not exists public.checkin_nudges (
  id uuid primary key default gen_random_uuid(),
  character_id uuid not null references public.characters (id) on delete cascade,
  week_start date not null,
  kind text not null default 'friday' check (kind in ('friday', 'saturday_morning')),
  sent_at timestamptz not null default now(),
  unique (character_id, week_start, kind)
);

create index if not exists idx_checkin_nudges_character on public.checkin_nudges (character_id);

alter table public.checkin_nudges enable row level security;

-- The repo requires a policy on every table. Players have none.
-- Staff may see that a reminder was sent. The body is not stored.
drop policy if exists checkin_nudges_staff_select on public.checkin_nudges;
create policy checkin_nudges_staff_select on public.checkin_nudges
  for select to authenticated
  using (public.is_dm() or public.is_admin());

revoke all on public.checkin_nudges from public, anon, authenticated;
grant select on public.checkin_nudges to authenticated;

create or replace function public.set_friday_nudge(p_on boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  update public.player_intake
  set friday_nudge = coalesce(p_on, false), updated_at = now()
  where user_id = auth.uid();
  if not found then
    raise exception 'Tell us about you first';
  end if;
end;
$$;

revoke all on function public.set_friday_nudge(boolean) from public, anon;
grant execute on function public.set_friday_nudge(boolean) to authenticated;
