-- The seed has been applied twice. It must be idempotent and keep the officer roster.

do $$
declare
  n int;
begin
  select count(*) into n from auth.users where email like '%@example.test';
  if n <> 12 then
    raise exception 'expected 12 test users, found %', n;
  end if;
  if (select app_role from public.profiles where email = 'dm@example.test') is distinct from 'dm' then
    raise exception 'dm role missing';
  end if;
  if (select can_approve_lore from public.profiles where email = 'dm@example.test') then
    raise exception 'dm should not approve lore';
  end if;
  if (select can_approve_lore from public.profiles where email = 'curator@example.test') is not true then
    raise exception 'curator is not a lore approver';
  end if;
  if (select count(*) from public.characters c join public.profiles p on p.id = c.user_id where p.email like '%@example.test') <> 9 then
    raise exception 'expected 9 test characters';
  end if;
  if (select count(*) from public.placeholder_profiles pp join public.profiles p on p.id = pp.profile_id where p.email like '%@example.test') <> 8 then
    raise exception 'expected 8 officer placeholders';
  end if;
  if not exists (
    select 1 from public.placeholder_profiles pp
    join public.profiles p on p.id = pp.profile_id
    where p.email = 'alexandria@example.test'
  ) then
    raise exception 'officer placeholder missing';
  end if;
  if exists (
    select 1 from public.placeholder_profiles pp
    join public.profiles p on p.id = pp.profile_id
    where p.email in ('spare-recruit@example.test', 'fresh-player@example.test')
  ) then
    raise exception 'a claim fixture player was marked as a placeholder';
  end if;
  if exists (
    select 1 from public.characters c
    join public.profiles p on p.id = c.user_id
    where p.email = 'fresh-player@example.test'
  ) then
    raise exception 'fresh player should have no character';
  end if;
  if (select c.squad_id from public.characters c join public.profiles p on p.id = c.user_id where p.email = 'spare-recruit@example.test') is not null then
    raise exception 'spare recruit should not be in a squad';
  end if;
  if (select c.name from public.characters c join public.profiles p on p.id = c.user_id where p.email = 'officer-north@example.test') is distinct from 'Test Officer North' then
    raise exception 'officer north sheet missing';
  end if;
  if exists (select 1 from public.profiles where email like '%melichar%@example.test') then
    raise exception 'recruit placeholder is still seeded';
  end if;
  if (select c.sheet->>'hp' from public.characters c join public.profiles p on p.id = c.user_id where p.email = 'alexandria@example.test') is distinct from '13' then
    raise exception 'Alexandria HP was not stored';
  end if;
  if (select c.dexterity from public.characters c join public.profiles p on p.id = c.user_id where p.email = 'alexandria@example.test') <> 16 then
    raise exception 'Alexandria final dexterity was not stored';
  end if;
  if (select c.class from public.characters c join public.profiles p on p.id = c.user_id where p.email = 'david@example.test') is distinct from 'Druid' then
    raise exception 'David class was changed';
  end if;
  if exists (
    select 1 from public.characters c
    join public.profiles p on p.id = c.user_id
    where p.email like '%@example.test'
      and cardinality(c.seed_flags) > 0
  ) then
    raise exception 'officer seed flags should be empty';
  end if;
  if (select c.sheet->'skills' ? 'Alchemy' from public.characters c join public.profiles p on p.id = c.user_id where p.email = 'alexandria@example.test') is not true then
    raise exception 'Alexandria skill label was not Alchemy';
  end if;
  if (select c.sheet->'spells' ? 'Druidcraft' from public.characters c join public.profiles p on p.id = c.user_id where p.email = 'alexandria@example.test') is not true then
    raise exception 'Alexandria spell was dropped';
  end if;
  if (select s.name from public.characters c join public.profiles p on p.id = c.user_id join public.squads s on s.id = c.squad_id where p.email = 'alexandria@example.test') is distinct from 'RBM' then
    raise exception 'Alexandria squad';
  end if;
  if (select s.name from public.characters c join public.profiles p on p.id = c.user_id join public.squads s on s.id = c.squad_id where p.email = 'david@example.test') is distinct from 'CCC' then
    raise exception 'David squad';
  end if;
  if (select c.strength from public.characters c join public.profiles p on p.id = c.user_id where p.email = 'jadross@example.test') <> 16 then
    raise exception 'Jadross final strength was not stored';
  end if;
end $$;
