-- Level 0 origins. Additive catalog rows and two nullable character columns.
-- Does not update, delete, or rewrite existing character rows.
-- Older characters keep their stored background, feat, and grants.
-- A human_feat or species_option left null means that choice was not recorded.

alter table public.characters
  add column if not exists human_feat text,
  add column if not exists species_option text;

comment on column public.characters.human_feat is
  'Extra origin feat id for a human at Level 0. Null on older rows and on other species.';
comment on column public.characters.species_option is
  'Lineage, ancestry, or edge id chosen at creation. Null on older rows and when the species has no choice.';

-- Brawler is the stored feat id. Older character rows may still say Tavern Brawler.
update public.origin_feats set
  display_name = 'Brawler',
  official_name = 'Brawler',
  summary = 'Fights with fists and whatever is at hand.'
where id = 'brawler';

insert into public.origin_feats (id, display_name, allowed, notes, official_name, summary)
values (
  'musician',
  'Rallying Song',
  true,
  'Label only. No proficiency picker. A character stores Musician.',
  'Musician',
  'Lifts spirits with a song.'
)
on conflict (id) do update set
  display_name = excluded.display_name,
  allowed = excluded.allowed,
  notes = excluded.notes,
  official_name = excluded.official_name,
  summary = excluded.summary;

-- Instruments the tavern player can choose. Existing tool rows are left in place.
select set_config('emc.seed', 'on', false);
insert into public.profession_tools (id, name, source, attribution)
values
  ('bagpipes', 'Bagpipes', 'srd-5.2', 'System Reference Document 5.2 by Wizards of the Coast LLC, CC BY 4.0.'),
  ('dulcimer', 'Dulcimer', 'srd-5.2', 'System Reference Document 5.2 by Wizards of the Coast LLC, CC BY 4.0.'),
  ('pan_flute', 'Pan flute', 'srd-5.2', 'System Reference Document 5.2 by Wizards of the Coast LLC, CC BY 4.0.'),
  ('shawm', 'Shawm', 'srd-5.2', 'System Reference Document 5.2 by Wizards of the Coast LLC, CC BY 4.0.'),
  ('viol', 'Viol', 'srd-5.2', 'System Reference Document 5.2 by Wizards of the Coast LLC, CC BY 4.0.')
on conflict (id) do nothing;

update public.content_species set
  summary = case id
    when 'aasimar' then 'A rare folk with a faintly radiant, otherworldly look. The Alchemists look down on them.'
    when 'tiefling' then 'A rare folk with an otherworldly look. The Alchemists look down on them.'
    else summary
  end
where id in ('aasimar', 'tiefling');
select set_config('emc.seed', 'off', false);

update public.recruit_backgrounds set name = 'Mender' where id = 'artisan';
update public.recruit_backgrounds set name = 'Thumb-on-the-Scale' where id = 'charlatan';
update public.recruit_backgrounds set name = 'Walled-Farm Hand' where id = 'farmer';
update public.recruit_backgrounds set name = 'Gate Warden' where id = 'guard';
update public.recruit_backgrounds set name = 'Bonesetter' where id = 'hermit';
update public.recruit_backgrounds set name = 'Market Trader' where id = 'merchant';
update public.recruit_backgrounds set
  name = 'House Servant',
  abilities = array['intelligence','wisdom','charisma'],
  skills = array['insight','persuasion'],
  tool_options = array['dice','dragonchess','cards','three_dragon_ante','cook','calligrapher'],
  origin_feat = 'Skilled'
where id = 'noble';
update public.recruit_backgrounds set
  name = 'Harbour Hand',
  origin_feat = 'Brawler'
where id = 'sailor';
update public.recruit_backgrounds set name = 'Tally Clerk' where id = 'scribe';
update public.recruit_backgrounds set name = 'Ruin Picker' where id = 'wayfarer';

insert into public.recruit_backgrounds (id, name, abilities, skills, tool_options, origin_feat)
values
  ('laborer', 'Hauler', array['strength','constitution','wisdom'], array['athletics','survival'], array['mason','carpenter'], 'Tough'),
  ('hunter', 'Hinterland Tracker', array['dexterity','constitution','wisdom'], array['survival','perception'], array['leatherworker'], 'Alert'),
  ('tinker', 'Salvage Mender', array['dexterity','intelligence','wisdom'], array['arcana','investigation'], array['tinker'], 'Crafter'),
  ('entertainer', 'Tavern Player', array['strength','dexterity','charisma'], array['acrobatics','performance'], array['bagpipes','drum','dulcimer','flute','horn','lute','lyre','pan_flute','shawm','viol'], 'Musician')
on conflict (id) do update set
  name = excluded.name,
  abilities = excluded.abilities,
  skills = excluded.skills,
  tool_options = excluded.tool_options,
  origin_feat = excluded.origin_feat,
  enabled = true;

drop function if exists public.resolve_creation_grants(text, text, text, text[], text);

create function public.resolve_creation_grants(
  p_background_id text,
  p_species text,
  p_tool_id text,
  p_feat_picks text[],
  p_species_pick text,
  p_human_feat text default null,
  p_human_feat_picks text[] default '{}',
  p_species_option text default null
) returns jsonb
language plpgsql
stable
set search_path = public
as $$
declare
  v_bg public.recruit_backgrounds%rowtype;
  v_skill_ids text[] := array[
    'acrobatics','animal_handling','arcana','athletics','deception','history','insight','intimidation',
    'investigation','medicine','nature','perception','performance','persuasion','religion','sleight_of_hand',
    'stealth','survival'
  ];
  v_skilled_tools text[] := array[
    'alchemist','brewer','calligrapher','carpenter','cartographer','cobbler','cook','glassblower','jeweler',
    'leatherworker','mason','painter','potter','smith','tinker','weaver','woodcarver',
    'disguise','forgery','herbalism','navigator','poisoner','thieves',
    'dice','dragonchess','cards','three_dragon_ante',
    'bagpipes','drum','dulcimer','flute','horn','lute','lyre','pan_flute','shawm','viol'
  ];
  v_crafter_tools text[] := array['carpenter','leatherworker','mason','potter','smith','tinker','weaver','woodcarver'];
  v_elf_skills text[] := array['insight','perception','survival'];
  -- Keep this list aligned with HUMAN_ORIGIN_FEATS. Lucky, Healer, and Magic Initiate stay off it.
  v_human_feats text[] := array['Crafter','Skilled','Brawler','Musician','Tough','Savage Attacker','Alert'];
  v_picks text[] := '{}';
  v_human_picks text[] := '{}';
  v_owned text[] := '{}';
  v_seen text[] := '{}';
  v_token text;
  v_kind text;
  v_id text;
  v_skills text[] := '{}';
  v_tools text[] := '{}';
  v_languages text[] := '{}';
  v_weapons text[] := '{}';
  v_species text;
  v_feat text;
  v_human text;
  v_option text;
  v_pick_feat text;
begin
  select * into v_bg from public.recruit_backgrounds where id = p_background_id and enabled;
  if not found then
    raise exception 'Choose your past.';
  end if;
  if p_tool_id is null or not (p_tool_id = any (v_bg.tool_options)) then
    raise exception 'Choose a tool this background allows.';
  end if;
  if v_bg.origin_feat = 'Magic Initiate' then
    raise exception 'That background is not offered';
  end if;

  v_feat := case when v_bg.origin_feat = 'Tavern Brawler' then 'Brawler' else v_bg.origin_feat end;
  v_human := nullif(btrim(coalesce(p_human_feat, '')), '');
  if v_human = 'Tavern Brawler' then
    v_human := 'Brawler';
  end if;
  v_option := nullif(btrim(coalesce(p_species_option, '')), '');

  select coalesce(array_agg(btrim(item.value) order by item.ord), '{}')
  into v_picks
  from unnest(coalesce(p_feat_picks, '{}')) with ordinality as item(value, ord)
  where btrim(item.value) <> '';

  select coalesce(array_agg(btrim(item.value) order by item.ord), '{}')
  into v_human_picks
  from unnest(coalesce(p_human_feat_picks, '{}')) with ordinality as item(value, ord)
  where btrim(item.value) <> '';

  v_owned := array['skill:' || v_bg.skills[1], 'skill:' || v_bg.skills[2], 'tool:' || p_tool_id];

  if v_feat = 'Skilled' then
    if cardinality(v_picks) <> 3 then
      raise exception 'Choose three skills or tools.';
    end if;
  elsif v_feat = 'Crafter' then
    if cardinality(v_picks) <> 3 then
      raise exception 'Choose three artisan''s tools.';
    end if;
  elsif cardinality(v_picks) <> 0 then
    raise exception 'That feat has no proficiency to choose.';
  end if;

  foreach v_token in array v_picks loop
    v_kind := split_part(v_token, ':', 1);
    v_id := split_part(v_token, ':', 2);
    if v_token is distinct from v_kind || ':' || v_id
       or split_part(v_token, ':', 3) <> ''
       or v_id !~ '^[a-z0-9_]+$' then
      raise exception 'Choose a proficiency from the list.';
    end if;
    if v_feat = 'Skilled' then
      if not (
        (v_kind = 'skill' and v_id = any (v_skill_ids))
        or (v_kind = 'tool' and v_id = any (v_skilled_tools))
      ) then
        raise exception 'Choose a proficiency from the list.';
      end if;
    elsif v_feat = 'Crafter' then
      if v_kind <> 'tool' or not (v_id = any (v_crafter_tools)) then
        raise exception 'Choose a proficiency from the list.';
      end if;
    end if;
    if v_token = any (v_owned) or v_token = any (v_seen) then
      raise exception 'Choose a proficiency you do not already have.';
    end if;
    v_seen := v_seen || v_token;
    if v_kind = 'skill' then
      v_skills := v_skills || v_id;
    elsif v_kind = 'tool' then
      v_tools := v_tools || v_id;
    elsif v_kind = 'language' then
      v_languages := v_languages || v_id;
    else
      v_weapons := v_weapons || v_id;
    end if;
  end loop;

  if p_species is distinct from 'human' then
    if v_human is not null or cardinality(v_human_picks) <> 0 then
      raise exception 'That people does not pick an extra feat.';
    end if;
  else
    if v_human is null then
      raise exception 'Choose an origin feat.';
    end if;
    if v_human = v_feat then
      raise exception 'Choose a different origin feat from the one your past already gave you.';
    end if;
    if v_human = 'Magic Initiate' or not (v_human = any (v_human_feats)) then
      raise exception 'Choose an origin feat from the list.';
    end if;
    v_pick_feat := v_human;
    if v_pick_feat = 'Skilled' then
      if cardinality(v_human_picks) <> 3 then
        raise exception 'Choose three skills or tools.';
      end if;
    elsif v_pick_feat = 'Crafter' then
      if cardinality(v_human_picks) <> 3 then
        raise exception 'Choose three artisan''s tools.';
      end if;
    elsif cardinality(v_human_picks) <> 0 then
      raise exception 'That feat has no proficiency to choose.';
    end if;
    foreach v_token in array v_human_picks loop
      v_kind := split_part(v_token, ':', 1);
      v_id := split_part(v_token, ':', 2);
      if v_token is distinct from v_kind || ':' || v_id
         or split_part(v_token, ':', 3) <> ''
         or v_id !~ '^[a-z0-9_]+$' then
        raise exception 'Choose a proficiency from the list.';
      end if;
      if v_pick_feat = 'Skilled' then
        if not (
          (v_kind = 'skill' and v_id = any (v_skill_ids))
          or (v_kind = 'tool' and v_id = any (v_skilled_tools))
        ) then
          raise exception 'Choose a proficiency from the list.';
        end if;
      elsif v_pick_feat = 'Crafter' then
        if v_kind <> 'tool' or not (v_id = any (v_crafter_tools)) then
          raise exception 'Choose a proficiency from the list.';
        end if;
      end if;
      if v_token = any (v_owned) or v_token = any (v_seen) then
        raise exception 'Choose a proficiency you do not already have.';
      end if;
      v_seen := v_seen || v_token;
      if v_kind = 'skill' then
        v_skills := v_skills || v_id;
      elsif v_kind = 'tool' then
        v_tools := v_tools || v_id;
      elsif v_kind = 'language' then
        v_languages := v_languages || v_id;
      else
        v_weapons := v_weapons || v_id;
      end if;
    end loop;
  end if;

  if v_feat = 'Brawler' or v_human = 'Brawler' then
    if not ('improvised' = any (v_weapons)) then
      v_weapons := array_append(v_weapons, 'improvised');
    end if;
  end if;

  v_species := nullif(btrim(coalesce(p_species_pick, '')), '');
  if p_species in ('human', 'elf') then
    if p_species = 'elf' then
      if not exists (
        select 1 from unnest(v_elf_skills) as skill_id
        where ('skill:' || skill_id) <> all (v_owned || v_seen)
      ) then
        raise exception 'Leave a skill open. Those are already on your papers.';
      end if;
    elsif not exists (
      select 1 from unnest(v_skill_ids) as skill_id
      where ('skill:' || skill_id) <> all (v_owned || v_seen)
    ) then
      raise exception 'Leave a skill open. Those are already on your papers.';
    end if;
    if v_species is null then
      raise exception 'Choose one skill.';
    end if;
    v_kind := split_part(v_species, ':', 1);
    v_id := split_part(v_species, ':', 2);
    if v_species is distinct from v_kind || ':' || v_id
       or v_kind <> 'skill'
       or v_id !~ '^[a-z0-9_]+$'
       or not (v_id = any (v_skill_ids))
       or (p_species = 'elf' and not (v_id = any (v_elf_skills))) then
      raise exception 'Choose a proficiency from the list.';
    end if;
    if v_species = any (v_owned) or v_species = any (v_seen) then
      raise exception 'Choose a proficiency you do not already have.';
    end if;
    v_skills := v_skills || v_id;
  elsif v_species is not null then
    raise exception 'That people has no proficiency to choose.';
  end if;

  if p_species = 'elf' then
    if v_option is null then
      raise exception 'Choose a lineage.';
    end if;
    if v_option not in ('drow', 'high', 'wood') then
      raise exception 'Choose a lineage from the list.';
    end if;
  elsif p_species = 'gnome' then
    if v_option is null then
      raise exception 'Choose a lineage.';
    end if;
    if v_option not in ('forest', 'rock') then
      raise exception 'Choose a lineage from the list.';
    end if;
  elsif p_species = 'goliath' then
    if v_option is null then
      raise exception 'Choose an ancestry.';
    end if;
    if v_option not in ('cloud', 'fire', 'frost', 'hill', 'stone', 'storm') then
      raise exception 'Choose a lineage from the list.';
    end if;
  elsif p_species = 'dragonborn' then
    if v_option is null then
      raise exception 'Choose an ancestry.';
    end if;
    if v_option not in ('acid', 'cold', 'fire', 'lightning', 'poison') then
      raise exception 'Choose a lineage from the list.';
    end if;
  elsif p_species = 'tiefling' then
    if v_option is null then
      raise exception 'Choose an edge.';
    end if;
    if v_option not in ('flare', 'venom', 'numb') then
      raise exception 'Choose a lineage from the list.';
    end if;
  elsif v_option is not null then
    raise exception 'That people has no lineage to choose.';
  end if;

  return jsonb_build_object(
    'skills', to_jsonb(v_skills),
    'tools', to_jsonb(v_tools),
    'languages', to_jsonb(v_languages),
    'weapons', to_jsonb(v_weapons)
  );
end;
$$;

drop function if exists public.file_recruitment_papers(text, text, text, text, text, text, text, text, text[], text);

create function public.file_recruitment_papers(
  p_name text,
  p_species text,
  p_background_id text,
  p_tool_id text,
  p_bonus_mode text,
  p_plus2 text,
  p_plus1 text,
  p_pronouns text default null,
  p_feat_picks text[] default '{}',
  p_species_pick text default null,
  p_human_feat text default null,
  p_human_feat_picks text[] default '{}',
  p_species_option text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bg public.recruit_backgrounds%rowtype;
  v_scores int[] := array[8, 8, 8, 8, 8, 8];
  v_names text[] := array['strength','dexterity','constitution','intelligence','wisdom','charisma'];
  i int;
  v_id uuid;
  v_grants jsonb;
  v_human text;
  v_option text;
begin
  select * into v_bg from public.recruit_backgrounds where id = p_background_id and enabled;
  if not found then
    raise exception 'Choose a background from the list';
  end if;
  if v_bg.origin_feat = 'Magic Initiate' then
    raise exception 'That background is not offered';
  end if;
  if p_tool_id is null or not (p_tool_id = any (v_bg.tool_options)) then
    raise exception 'Choose a tool this background allows';
  end if;
  if p_bonus_mode = 'plus1' then
    for i in 1..6 loop
      if v_names[i] = any (v_bg.abilities) then
        v_scores[i] := 9;
      end if;
    end loop;
  elsif p_bonus_mode = 'plus2' then
    if p_plus2 is null or p_plus1 is null or p_plus2 = p_plus1
       or not (p_plus2 = any (v_bg.abilities))
       or not (p_plus1 = any (v_bg.abilities)) then
      raise exception 'Put +2 and +1 on two different abilities from the background';
    end if;
    for i in 1..6 loop
      if v_names[i] = p_plus2 then
        v_scores[i] := 10;
      elsif v_names[i] = p_plus1 then
        v_scores[i] := 9;
      end if;
    end loop;
  else
    raise exception 'Choose +1 to all three, or +2 and +1';
  end if;
  if not public.starting_array_valid(v_scores[1], v_scores[2], v_scores[3], v_scores[4], v_scores[5], v_scores[6]) then
    raise exception 'Invalid starting array';
  end if;
  v_human := nullif(btrim(coalesce(p_human_feat, '')), '');
  if v_human = 'Tavern Brawler' then
    v_human := 'Brawler';
  end if;
  v_option := nullif(btrim(coalesce(p_species_option, '')), '');
  v_grants := public.resolve_creation_grants(
    p_background_id,
    p_species,
    p_tool_id,
    p_feat_picks,
    p_species_pick,
    v_human,
    p_human_feat_picks,
    v_option
  );
  v_id := public.create_character(
    p_name,
    v_bg.name,
    v_bg.name,
    p_tool_id,
    v_bg.skills[1],
    p_species,
    v_scores[1], v_scores[2], v_scores[3], v_scores[4], v_scores[5], v_scores[6]
  );
  update public.characters
  set background_id = v_bg.id,
      background_skills = v_bg.skills,
      origin_feat = case when v_bg.origin_feat = 'Tavern Brawler' then 'Brawler' else v_bg.origin_feat end,
      pronouns = nullif(btrim(coalesce(p_pronouns, '')), ''),
      granted_skills = public.jsonb_text_list(v_grants->'skills'),
      granted_tools = public.jsonb_text_list(v_grants->'tools'),
      granted_languages = public.jsonb_text_list(v_grants->'languages'),
      granted_weapons = public.jsonb_text_list(v_grants->'weapons'),
      human_feat = case when p_species = 'human' then v_human else null end,
      species_option = v_option
  where id = v_id;
  return v_id;
end;
$$;

revoke all on function public.resolve_creation_grants(text, text, text, text[], text, text, text[], text) from public, anon;
revoke all on function public.file_recruitment_papers(text, text, text, text, text, text, text, text, text[], text, text, text[], text) from public, anon;
grant execute on function public.resolve_creation_grants(text, text, text, text[], text, text, text[], text) to authenticated;
grant execute on function public.file_recruitment_papers(text, text, text, text, text, text, text, text, text[], text, text, text[], text) to authenticated;
