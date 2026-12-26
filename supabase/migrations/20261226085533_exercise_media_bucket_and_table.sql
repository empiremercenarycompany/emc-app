-- exercise_media_bucket_and_table
-- Private storage for coach-approved exercise form loops, plus the table that maps
-- each exercise to its clip and poster. Approved by John on Dec 26, 2026.
-- Staff = curator (coach), dm, or admin, matching the existing exercises policies.
-- Storage bucket and object policies run only when the storage schema is installed,
-- matching the other storage migrations. Plain Postgres tests skip that block.

-- 1. Private bucket
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('exercise-media', 'exercise-media', false, 2097152, array['video/mp4', 'image/jpeg', 'image/webp'])
  on conflict (id) do update
    set public = false,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;
end $$;

-- 2. Table
create table if not exists public.exercise_media (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  slug text not null,
  video_path text not null,
  poster_path text not null,
  status text not null default 'draft' check (status in ('draft', 'approved', 'retired')),
  approved_by uuid references auth.users (id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint exercise_media_guild_exercise_key unique (guild_id, exercise_id),
  constraint exercise_media_guild_slug_key unique (guild_id, slug)
);

comment on table public.exercise_media is
  'Form-loop clip and poster for an exercise. Files live in the private exercise-media bucket; paths are object names inside that bucket.';

create index if not exists idx_exercise_media_exercise_id on public.exercise_media (exercise_id);
create index if not exists idx_exercise_media_approved_by on public.exercise_media (approved_by);

create or replace function public.exercise_media_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.exercise_media_touch_updated_at() from public, anon, authenticated;

drop trigger if exists exercise_media_touch_updated_at on public.exercise_media;
create trigger exercise_media_touch_updated_at
  before update on public.exercise_media
  for each row execute function public.exercise_media_touch_updated_at();

alter table public.exercise_media enable row level security;

revoke all on public.exercise_media from anon;
grant select, insert, update, delete on public.exercise_media to authenticated;
revoke truncate, trigger, references on public.exercise_media from authenticated;

-- Members of the guild see approved clips. Staff see drafts and retired clips too.
drop policy if exists exercise_media_select on public.exercise_media;
create policy exercise_media_select on public.exercise_media
  for select to authenticated
  using (
    (select public.is_member(guild_id))
    and (
      status = 'approved'
      or (select public.is_curator())
      or (select public.is_dm())
      or (select public.is_admin())
    )
  );

drop policy if exists exercise_media_staff_insert on public.exercise_media;
create policy exercise_media_staff_insert on public.exercise_media
  for insert to authenticated
  with check (
    (select public.is_member(guild_id))
    and ((select public.is_curator()) or (select public.is_dm()) or (select public.is_admin()))
  );

drop policy if exists exercise_media_staff_update on public.exercise_media;
create policy exercise_media_staff_update on public.exercise_media
  for update to authenticated
  using (
    (select public.is_member(guild_id))
    and ((select public.is_curator()) or (select public.is_dm()) or (select public.is_admin()))
  )
  with check (
    (select public.is_member(guild_id))
    and ((select public.is_curator()) or (select public.is_dm()) or (select public.is_admin()))
  );

drop policy if exists exercise_media_staff_delete on public.exercise_media;
create policy exercise_media_staff_delete on public.exercise_media
  for delete to authenticated
  using (
    (select public.is_member(guild_id))
    and ((select public.is_curator()) or (select public.is_dm()) or (select public.is_admin()))
  );

-- 3. Storage policies for the private bucket.
-- Guild members can read an object only when it belongs to an approved clip in their guild,
-- so signed URLs work for players. Staff can read every object in the bucket.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'storage') then
    return;
  end if;

  drop policy if exists exercise_media_objects_select on storage.objects;
  create policy exercise_media_objects_select on storage.objects
    for select to authenticated
    using (
      bucket_id = 'exercise-media'
      and (
        (select public.is_curator())
        or (select public.is_dm())
        or (select public.is_admin())
        or exists (
          select 1
          from public.exercise_media m
          where m.status = 'approved'
            and (m.video_path = storage.objects.name or m.poster_path = storage.objects.name)
            and (select public.is_member(m.guild_id))
        )
      )
    );

  drop policy if exists exercise_media_objects_insert on storage.objects;
  create policy exercise_media_objects_insert on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'exercise-media'
      and ((select public.is_curator()) or (select public.is_dm()) or (select public.is_admin()))
    );

  drop policy if exists exercise_media_objects_update on storage.objects;
  create policy exercise_media_objects_update on storage.objects
    for update to authenticated
    using (
      bucket_id = 'exercise-media'
      and ((select public.is_curator()) or (select public.is_dm()) or (select public.is_admin()))
    )
    with check (
      bucket_id = 'exercise-media'
      and ((select public.is_curator()) or (select public.is_dm()) or (select public.is_admin()))
    );

  drop policy if exists exercise_media_objects_delete on storage.objects;
  create policy exercise_media_objects_delete on storage.objects
    for delete to authenticated
    using (
      bucket_id = 'exercise-media'
      and ((select public.is_curator()) or (select public.is_dm()) or (select public.is_admin()))
    );
end $$;
