do $$
begin
  if (select count(*) from public.recruit_backgrounds where enabled) <> 16 then
    raise exception 'expected 16 recruitment backgrounds';
  end if;
  if exists (
    select 1 from public.recruit_backgrounds
    where origin_feat ilike '%magic initiate%'
       or id in ('acolyte', 'guide', 'sage')
  ) then
    raise exception 'a Magic Initiate background is offered';
  end if;
  if (select tool_options[1] from public.recruit_backgrounds where id = 'farmer') is distinct from 'carpenter' then
    raise exception 'farmer tool drifted';
  end if;
  if cardinality((select tool_options from public.recruit_backgrounds where id = 'artisan')) < 2 then
    raise exception 'artisan should offer a tool choice';
  end if;
  if (select origin_feat from public.recruit_backgrounds where id = 'sailor') is distinct from 'Brawler' then
    raise exception 'sailor feat drifted';
  end if;
  if (select skills from public.recruit_backgrounds where id = 'noble') is distinct from array['insight','persuasion'] then
    raise exception 'house servant skills drifted';
  end if;
  if (select abilities from public.recruit_backgrounds where id = 'noble') is distinct from array['intelligence','wisdom','charisma'] then
    raise exception 'house servant abilities drifted';
  end if;
  if (select origin_feat from public.recruit_backgrounds where id = 'entertainer') is distinct from 'Musician' then
    raise exception 'entertainer feat drifted';
  end if;
end $$;
