-- DM soundboard library and cue mappings. Additive. Not applied to a hosted project by this change.
-- Audio bytes stay private. Players, curators, and other companies cannot read them.

create table public.dm_sound_assets (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  title text not null,
  author text,
  source_url text,
  license text not null,
  license_url text,
  mime text not null,
  byte_size int not null check (byte_size > 0 and byte_size <= 4194304),
  bytes bytea not null,
  starter_key text,
  uploaded_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (guild_id, starter_key)
);

create table public.dm_sound_mappings (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references public.guilds (id) on delete cascade,
  cue_type text not null check (cue_type in ('ambience', 'music', 'one-shot')),
  cue_key text not null,
  cue_label text not null,
  asset_id uuid not null references public.dm_sound_assets (id) on delete cascade,
  asset_id_b uuid references public.dm_sound_assets (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (guild_id, cue_type, cue_key),
  check (cue_type = 'ambience' or asset_id_b is null)
);

create table public.dm_sound_settings (
  guild_id uuid primary key references public.guilds (id) on delete cascade,
  combat_asset_id uuid references public.dm_sound_assets (id) on delete set null,
  updated_at timestamptz not null default now()
);

create index dm_sound_assets_guild on public.dm_sound_assets (guild_id, title);
create index dm_sound_mappings_guild on public.dm_sound_mappings (guild_id, cue_type, cue_key);

alter table public.dm_sound_assets enable row level security;
alter table public.dm_sound_mappings enable row level security;
alter table public.dm_sound_settings enable row level security;

create policy dm_sound_assets_dm on public.dm_sound_assets
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

create policy dm_sound_mappings_dm on public.dm_sound_mappings
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

create policy dm_sound_settings_dm on public.dm_sound_settings
  for all to authenticated
  using ((public.is_dm() or public.is_admin()) and public.is_member(guild_id))
  with check ((public.is_dm() or public.is_admin()) and public.is_member(guild_id));

revoke all on public.dm_sound_assets from public, anon, authenticated;
revoke all on public.dm_sound_mappings from public, anon, authenticated;
revoke all on public.dm_sound_settings from public, anon, authenticated;

grant select, insert, update, delete on public.dm_sound_assets to authenticated;
grant select, insert, update, delete on public.dm_sound_mappings to authenticated;
grant select, insert, update, delete on public.dm_sound_settings to authenticated;

comment on table public.dm_sound_assets is
  'Private DM sound files. Bytes are served only through the DM audio route.';
comment on column public.dm_sound_assets.bytes is
  'Private audio. Not granted to anon. The DM audio route checks the dashboard role before reading.';
