/** Columns the shared viewer needs on every signed-in page. Sheet JSON stays off this list. */
export const CHARACTER_VIEWER_COLUMNS =
  "id, user_id, guild_id, squad_id, name, species, class, level, rank, strength, dexterity, constitution, intelligence, wisdom, charisma, physical_points, constitution_points, mental_points, social_points, free_points, inducted_at, portrait_url, constitution_goal_id, created_at, archived_at";

/** Full sheet row. Loaded only on the Character tab, where the JSON card is shown. */
export const CHARACTER_SHEET_COLUMNS = `${CHARACTER_VIEWER_COLUMNS}, profession, profession_tool, profession_skill, origin_word, background_id, background_skills, origin_feat, human_feat, species_option, granted_skills, granted_tools, granted_languages, granted_weapons, share_logs, notes, subclass_name, subclass_features, subclass_spells, background_bonus, play, sheet, seed_flags`;
