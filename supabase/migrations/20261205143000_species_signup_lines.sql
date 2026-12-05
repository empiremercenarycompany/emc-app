-- Final species sign-up lines, and Seraph / Inferni catalog names.
-- Updates content_species only. Stored ids stay aasimar and tiefling.
-- Does not update, delete, or rewrite character rows.

select set_config('emc.seed', 'on', false);

update public.content_species set
  name = case id
    when 'aasimar' then 'Seraph'
    when 'tiefling' then 'Inferni'
    else name
  end,
  summary = case id
    when 'human' then $emc$Humans are a prolific people found in every trade and corner of the Empire; they are known for curiosity, ambition, and a habit of crossing paths with other folk.$emc$
    when 'dwarf' then $emc$Dwarves are a sturdy mountain people who live for legacy, building works and names meant to outlast them; they mine gold like no one else, not to hoard it but to bargain with, because gold gets dwarves what they want.$emc$
    when 'elf' then $emc$Elves are a long-lived people who prize propriety and custom; in the Empire, High Elves are often found in government and records, Wood Elves often steward farms, timber, and hunting, and Drow often lead markets, workshops, and merchant collectives.$emc$
    when 'gnome' then $emc$Gnomes, half halfling and half elf, are tinkerers at heart, the blue-collar tradesfolk of artifice and clockwork, who care about what works and not what's grand.$emc$
    when 'goliath' then $emc$Goliaths are a tall people of giant blood, able to haul great weights, and many travel as tight-knit family caravans; some settle in cities as laborers, artisans, and smiths, and the Alchemists look down on them.$emc$
    when 'halfling' then $emc$Halflings are rural folk who split from other humans long ago in small, insular places, from tidy idyllic villages to moonshine-running hill clans; they grew small, stealthy and self-sufficient, and because their tight-knit towns share far more than the wider world does, outsiders call them thieves.$emc$
    when 'orc' then $emc$Orcs are a strong, fierce people; many serve as marines on Alchemist ships, where most Alchemists treat them very poorly, and after that service they settle where they like, some as guards or hands, and some as scholars, scribes, or artisans.$emc$
    when 'dragonborn' then $emc$Dragonborn are half-dragons with an elemental core that gives them a dragon's breath; some are born into proud noble houses and knightly orders founded by a dragon, while others are lowborn and make their own way.$emc$
    when 'aasimar' then $emc$Seraphs are a rare people with a faintly radiant, otherworldly look; the Alchemists look down on them, and many make their own way in the Empire rather than rise in Alchemist service.$emc$
    when 'tiefling' then $emc$Inferni, each one an Infernus, are a rare people with an otherworldly look and eyes that catch and throw back the light; the Alchemists look down on them, and many make their own way in the Empire rather than rise in Alchemist service.$emc$
    else summary
  end
where id in ('human', 'dwarf', 'elf', 'gnome', 'goliath', 'halfling', 'orc', 'dragonborn', 'aasimar', 'tiefling');

select set_config('emc.seed', 'off', false);
