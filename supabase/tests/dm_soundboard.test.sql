-- DM soundboard privacy. Disposable database only. Fictional names.

insert into auth.users (id, email) values
  ('98989898-9898-4989-8989-989898989801', 'dm-sound@example.test'),
  ('98989898-9898-4989-8989-989898989802', 'player-sound@example.test'),
  ('98989898-9898-4989-8989-989898989803', 'curator-sound@example.test'),
  ('98989898-9898-4989-8989-989898989804', 'dm-sound-other@example.test');

select set_config('emc.profile_admin', 'on', false);
update public.profiles set app_role = 'dm' where id = '98989898-9898-4989-8989-989898989801';
update public.profiles set app_role = 'curator' where id = '98989898-9898-4989-8989-989898989803';
update public.profiles set app_role = 'dm' where id = '98989898-9898-4989-8989-989898989804';
select set_config('emc.profile_admin', 'off', false);

insert into public.guilds (id, name, slug) values
  ('23232323-2323-4232-8232-232323232323', 'Other sound company', 'other-sound');

delete from public.guild_memberships where user_id = '98989898-9898-4989-8989-989898989804';
insert into public.guild_memberships (guild_id, user_id)
values ('23232323-2323-4232-8232-232323232323', '98989898-9898-4989-8989-989898989804');

insert into public.dm_sound_assets (id, guild_id, title, license, mime, byte_size, bytes, starter_key)
values (
  '98989898-9898-4989-8989-9898989898a1',
  '11111111-1111-4111-8111-111111111111',
  'Steady gears',
  'CC0-1.0',
  'audio/wav',
  4,
  'RIFF'::bytea,
  'steady-gears'
);

insert into public.dm_sound_mappings (guild_id, cue_type, cue_key, cue_label, asset_id)
values (
  '11111111-1111-4111-8111-111111111111',
  'music',
  'steady gears',
  'Steady gears',
  '98989898-9898-4989-8989-9898989898a1'
);

select set_config('request.jwt.claim.sub', '98989898-9898-4989-8989-989898989801', false);
set role authenticated;
do $$
declare
  v_n int;
begin
  select count(*) into v_n from public.dm_sound_assets;
  if v_n <> 1 then raise exception 'DM saw % sound files', v_n; end if;
  select count(*) into v_n from public.dm_sound_mappings where cue_key = 'steady gears';
  if v_n <> 1 then raise exception 'DM lost a saved mapping'; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '98989898-9898-4989-8989-989898989802', false);
set role authenticated;
do $$
declare
  v_n int;
begin
  select count(*) into v_n from public.dm_sound_assets;
  if v_n <> 0 then raise exception 'player saw sound files'; end if;
  select count(*) into v_n from public.dm_sound_mappings;
  if v_n <> 0 then raise exception 'player saw cue mappings'; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '98989898-9898-4989-8989-989898989803', false);
set role authenticated;
do $$
declare
  v_n int;
begin
  select count(*) into v_n from public.dm_sound_assets;
  if v_n <> 0 then raise exception 'curator saw sound files'; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '98989898-9898-4989-8989-989898989804', false);
set role authenticated;
do $$
declare
  v_n int;
begin
  select count(*) into v_n from public.dm_sound_assets;
  if v_n <> 0 then raise exception 'other company DM saw sound files'; end if;
end $$;
reset role;

select set_config('request.jwt.claim.sub', '', false);
set role anon;
do $$
begin
  perform 1 from public.dm_sound_assets;
  raise exception 'anon read sound files';
exception
  when insufficient_privilege then null;
end $$;
reset role;

delete from public.dm_sound_mappings where guild_id = '11111111-1111-4111-8111-111111111111';
delete from public.dm_sound_assets where id = '98989898-9898-4989-8989-9898989898a1';
delete from public.guilds where id = '23232323-2323-4232-8232-232323232323';
delete from auth.users where id in (
  '98989898-9898-4989-8989-989898989801',
  '98989898-9898-4989-8989-989898989802',
  '98989898-9898-4989-8989-989898989803',
  '98989898-9898-4989-8989-989898989804'
);
