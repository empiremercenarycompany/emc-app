import { headers } from "next/headers";
import Link from "next/link";
import roster from "../../../supabase/seed/roster.json";
import { devLoginAllowed } from "@/lib/dev-login";
import { CharacterSheet } from "@/components/character-sheet";
import { GearInventory } from "@/components/gear-inventory";
import { GrowthSlots } from "@/components/growth-slots";
import { NpcForm } from "@/components/npc-form";
import { ResultForm } from "@/components/result-form";
import { Notice, Page, Panel } from "@/components/ui";
import { saveBuildPlan } from "@/lib/actions/campaign";
import { useBuff } from "@/lib/actions/muster";
import { saveNotes, spendIncrease } from "@/lib/actions/character";
import { setSubclass } from "@/lib/actions/staff";
import { CHARACTER_SHEET_COLUMNS } from "@/lib/character-columns";
import { sheetTabIndex } from "@/components/sheet/tabs";
import { loadSheetInventory } from "@/lib/inventory-load";
import { sheetPreviewFixture } from "@/lib/sheet-preview-fixtures";
import { loadViewer, setupMessage } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";
import { preInductionHp } from "@/lib/rules/checkin";
import { weeksShowedUpLabel } from "@/lib/rules/showed-up";
import { LEVEL_FOUR_STEPS_DEFAULT } from "@/lib/rules/level-four";
import {
  constitutionBankReady,
  constitutionGoalCurrent,
  constitutionGoalOption,
  constitutionInitiative,
  CON_GOAL_SCORE_MIN_DEFAULT,
} from "@/lib/rules/constitution-goal";
import { currentWeekStart } from "@/lib/rules/dates";
import { backgroundLabel, featLabel } from "@/lib/rules/backgrounds";
import { alsoTrainedLabels, characterSkillIds } from "@/lib/rules/proficiency-grants";
import { speciesLabel } from "@/lib/rules/species-names";
import { affordableIncreases, increaseBankLabel } from "@/lib/rules/impact";
import { ABILITIES, type AbilityName } from "@/lib/rules/starting-array";
import type { CombatInput } from "@/lib/rules/sheet-math";
import { GrewUpForm } from "@/components/grew-up-form";
import { PortraitForm } from "@/components/portrait-form";
import { signedPortraitUrl } from "@/lib/portraits";
import { allowanceFor } from "@/lib/pacing-config";
import { isLogApprover, isStaff, type CharacterRow } from "@/lib/types";

const LABELS: Record<AbilityName, string> = {
  strength: "Strength",
  dexterity: "Dexterity",
  constitution: "Constitution",
  intelligence: "Intelligence",
  wisdom: "Wisdom",
  charisma: "Charisma",
};

const BANK: Record<string, string> = {
  physical: "workouts",
  constitution: "nutrition and sleep",
  mental: "mental goals",
  social: "social goals",
  free: "attendance",
};

const SOURCE: Record<string, string> = {
  workout: "Work",
  goal: "Goal",
  attendance: "Attendance",
  spend: "Build",
  muster: "Table Muster",
};

function abilityLabel(name: string) {
  return LABELS[name as AbilityName] ?? name;
}

function combatFor(
  row: CharacterRow,
  extra: { initiativeExtra: number; initiativeNote: string | null },
): CombatInput {
  return {
    rank: row.rank,
    className: row.class,
    subclassName: row.subclass_name ?? null,
    level: row.level,
    inducted: Boolean(row.inducted_at) || Boolean(row.class),
    scores: {
      strength: row.strength,
      dexterity: row.dexterity,
      constitution: row.constitution,
      intelligence: row.intelligence,
      wisdom: row.wisdom,
      charisma: row.charisma,
    },
    species: row.species,
    speciesOption: row.species_option ?? null,
    originFeat: row.origin_feat ?? null,
    humanFeat: row.human_feat ?? null,
    featNames: row.sheet?.feats ?? null,
    backgroundId: row.background_id ?? null,
    toolId: row.profession_tool,
    grantedLanguages: row.granted_languages ?? null,
    grantedWeapons: row.granted_weapons ?? null,
    skillIds: characterSkillIds(row),
    recordedAttacks: row.sheet?.attacks ?? null,
    recordedSpells: row.sheet?.spells ?? null,
    recordedFeatures: row.sheet?.features ?? null,
    subclassFeatures: row.subclass_features ?? null,
    subclassSpells: row.subclass_spells ?? null,
    recordedAc: null,
    recordedSpeed: null,
    initiativeExtra: extra.initiativeExtra,
    initiativeNote: extra.initiativeNote,
    backgroundBonus: row.background_bonus ?? null,
    play: row.play ?? null,
  };
}

export default async function CharacterPage({
  searchParams,
}: {
  searchParams?: Promise<{ preview?: string; welcomed?: string; recruit?: string; tab?: string }>;
}) {
  const viewer = await loadViewer();
  const setup = setupMessage(viewer);
  const params = await searchParams;
  const initialTab = sheetTabIndex(params?.tab);
  const previewName = params?.preview;
  const host = (await headers()).get("host");
  if (!viewer.userId && previewName && devLoginAllowed(process.env.NEXT_PUBLIC_DEV_LOGIN, host)) {
    const fixture = sheetPreviewFixture(previewName);
    if (fixture) {
      return (
        <Page mark={false}>
          <CharacterSheet
            initialTab={initialTab}
            name={fixture.name}
            classLabel={fixture.classLabel}
            level={fixture.level}
            scores={fixture.scores}
            hp={fixture.hp}
            skillId={null}
            skillIds={fixture.skillIds}
            combat={fixture.combat}
            sheetInventory={fixture.inventory}
            features={<p className="text-mute">{fixture.features}</p>}
            inventory={<GearInventory play={fixture.combat.play} />}
            npcs={<p className="text-mute">No notes yet.</p>}
            progress={
              <>
                <p className="text-mute">{fixture.progress}</p>
                {fixture.growthPools
                  ? affordableIncreases(fixture.scores, fixture.growthPools).map((increase) => (
                      <p key={`${increase.ability}-${increase.to}`}>
                        Raise {LABELS[increase.ability]} · costs {increase.cost} Growth. From{" "}
                        {increaseBankLabel(increase, BANK)} · {increase.from} to {increase.to}.
                      </p>
                    ))
                  : null}
              </>
            }
            subclass={
              fixture.level >= 3
                ? {
                    name: fixture.combat.subclassName,
                    features: null,
                    spells: null,
                  }
                : null
            }
          />
        </Page>
      );
    }
    const row = roster.characters.find((item) => item.name === previewName);
    if (row) {
      const scores = row.scores;
      return (
        <Page mark={false}>
          <CharacterSheet initialTab={initialTab}
            name={row.name}
            classLabel={`${speciesLabel(row.species, row.species.charAt(0).toUpperCase() + row.species.slice(1))}${row.lineage ? ` · ${row.lineage}` : ""} · ${row.className}`}
            level={row.level}
            scores={scores}
            hp={row.hp}
            skillId={null}
            acOverride={null}
            speedOverride={null}
            saves={row.saves}
            recordedSkills={row.skills}
            recordedAttacks={row.attacks}
            recordedFeatures={row.features}
            recordedSpells={row.spells}
            recordedFeats={row.feats}
            conflicts={row.seedFlags}
            combat={{
              rank: "Recruit",
              className: row.className,
              subclassName: null,
              level: row.level,
              inducted: true,
              scores,
              species: row.species,
              speciesOption: row.lineage.toLowerCase().includes("wood") ? "wood" : row.lineage.toLowerCase().includes("stone") ? "stone" : row.lineage.toLowerCase().includes("forest") ? "forest" : null,
              originFeat: null,
              humanFeat: null,
              featNames: row.feats,
              backgroundId: null,
              toolId: null,
              grantedLanguages: null,
              grantedWeapons: null,
              skillIds: [],
              recordedAttacks: row.attacks,
              recordedSpells: row.spells,
              recordedFeatures: row.features,
              recordedAc: null,
              recordedSpeed: null,
              initiativeExtra: 0,
              initiativeNote: null,
              backgroundBonus: null,
              play: null,
            }}
            features={<p className="text-mute">{row.background}</p>}
            inventory={<GearInventory play={null} />}
            npcs={<p className="text-mute">No notes yet.</p>}
            progress={<p className="text-mute">Progress sits on this tab.</p>}
          />
        </Page>
      );
    }
  }
  if (!viewer.userId) {
    return (
      <Page mark={false}>
        {setup ? <Notice>{setup}</Notice> : null}
        <p>Sign in to open your sheet.</p>
        <CharacterSheet initialTab={initialTab}
          name="Recruit"
          classLabel="Not yet inducted"
          level={1}
          scores={{ strength: 8, dexterity: 8, constitution: 8, intelligence: 8, wisdom: 8, charisma: 8 }}
          hp={preInductionHp({ constitution: 8, species: null, originWord: null })}
          skillId={null}
          combat={{
            rank: "Recruit",
            className: null,
            subclassName: null,
            level: 1,
            inducted: false,
            scores: { strength: 8, dexterity: 8, constitution: 8, intelligence: 8, wisdom: 8, charisma: 8 },
            species: null,
            speciesOption: null,
            originFeat: null,
            humanFeat: null,
            featNames: null,
            backgroundId: null,
            toolId: null,
            grantedLanguages: null,
            grantedWeapons: null,
            skillIds: [],
            recordedAttacks: null,
            recordedSpells: null,
            recordedAc: null,
            recordedSpeed: null,
            initiativeExtra: 0,
            initiativeNote: null,
            backgroundBonus: null,
            play: null,
          }}
          features={<p className="text-mute">Features arrive with induction.</p>}
          inventory={<GearInventory play={null} />}
          npcs={<NpcForm characterId={null} />}
          progress={
            <>
              <p>Not final yet: see your DM or coach to lock these in.</p>
              <p>Ready to move. A confirmed change can go back until the next session starts.</p>
              <p>Locked. When the next session starts, a confirmed change stays.</p>
              <p className="text-mute">What you have not placed stays ready, however old it is.</p>
            </>
          }
        />
        <GrewUpForm request={null} />
        <Link className="button primary" href="/sign-in">
          Join the Company
        </Link>
      </Page>
    );
  }
  const recruitId = params?.recruit?.trim();
  if (recruitId && viewer.userId && isLogApprover(viewer.role) && recruitId !== viewer.character?.id) {
    const recruitClient = await createClient();
    const recruit = (
      recruitClient && viewer.guildId
        ? (
            await recruitClient
              .from("characters")
              .select(CHARACTER_SHEET_COLUMNS)
              .eq("id", recruitId)
              .eq("guild_id", viewer.guildId)
              .is("archived_at", null)
              .maybeSingle()
          ).data
        : null
    ) as CharacterRow | null;
    if (!recruit) {
      return (
        <Page mark={false}>
          <p>That sheet is not in this company.</p>
        </Page>
      );
    }
    const recruitScores = {
      strength: recruit.strength,
      dexterity: recruit.dexterity,
      constitution: recruit.constitution,
      intelligence: recruit.intelligence,
      wisdom: recruit.wisdom,
      charisma: recruit.charisma,
    };
    const recruitPortrait = recruitClient ? await signedPortraitUrl(recruitClient, recruit.portrait_url) : null;
    return (
        <Page lede={recruit.name} mark={false}>
        <CharacterSheet initialTab={initialTab}
          portraitSrc={recruitPortrait}
          name={recruit.name}
          classLabel={`${recruit.rank} · ${recruit.class ?? "Not yet inducted"}`}
          level={recruit.level}
          scores={recruitScores}
          hp={
            recruit.sheet?.hp ??
            preInductionHp({
              constitution: recruit.constitution,
              species: recruit.species,
              originWord: recruit.origin_word,
              originFeat: recruit.origin_feat,
              humanFeat: recruit.human_feat,
            })
          }
          skillId={recruit.profession_skill}
          skillIds={characterSkillIds(recruit)}
          alsoTrained={alsoTrainedLabels(recruit)}
          readOnly
          combat={combatFor(recruit, { initiativeExtra: 0, initiativeNote: null })}
          acOverride={null}
          speedOverride={null}
          saves={recruit.sheet?.saves ?? null}
          recordedSkills={recruit.sheet?.skills ?? null}
          recordedAttacks={recruit.sheet?.attacks ?? null}
          recordedFeatures={recruit.sheet?.features ?? null}
          recordedSpells={recruit.sheet?.spells ?? null}
          recordedFeats={recruit.sheet?.feats ?? null}
          features={
            <>
              <p>
                {recruit.rank}
                {recruit.class || recruit.inducted_at ? ` · level ${recruit.level}` : ""}
                {recruit.species ? ` · ${speciesLabel(recruit.species)}` : ""}
              </p>
            </>
          }
          inventory={<GearInventory play={recruit.play} />}
          npcs={<p className="text-mute">Open the recruit&apos;s story from the table.</p>}
          progress={<p>Build changes stay with the recruit until you finalize them in person.</p>}
          subclass={
            recruit.level >= 3
              ? {
                  name: recruit.subclass_name ?? null,
                  features: recruit.subclass_features ?? null,
                  spells: recruit.subclass_spells ?? null,
                }
              : null
          }
        />
        {isStaff(viewer.role) ? (
          <ResultForm action={setSubclass} submit="Save subclass">
            <input type="hidden" name="character_id" value={recruit.id} />
            <label>
              Subclass name
              <input name="subclass_name" defaultValue={recruit.subclass_name ?? ""} />
            </label>
            <label>
              Features
              <textarea name="subclass_features" defaultValue={recruit.subclass_features ?? ""} />
            </label>
            <label>
              Spells
              <textarea name="subclass_spells" defaultValue={recruit.subclass_spells ?? ""} />
            </label>
          </ResultForm>
        ) : null}
      </Page>
    );
  }

  if (!viewer.character) {
    return (
      <Page title="Character" lede="Not yet inducted" mark={false}>
        <Link className="button primary" href="/character/new">
          Fill Out Recruitment Papers
        </Link>
        <p>
          <Link href="/claim">Have an officer code from the DM?</Link>
        </p>
      </Page>
    );
  }

  const viewerCharacter = viewer.character;
  const supabase = await createClient();
  const weekStart = currentWeekStart(viewer.today);
  const [
    sheetResult,
    audit,
    ledger,
    earnedRows,
    weeksUp,
    recentDays,
    impactResult,
    mobilityResult,
    buffs,
    npcs,
    goalMarkResult,
    stepQuery,
    grewUp,
    portraitSrc,
  ] = await Promise.all([
    supabase
      ? supabase.from("characters").select(CHARACTER_SHEET_COLUMNS).eq("id", viewerCharacter.id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      ? supabase
          .from("progression_audit")
          .select("id, kind, from_value, to_value, reason, created_at")
          .eq("character_id", viewerCharacter.id)
          .order("created_at", { ascending: false })
          .limit(20)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase
      ? supabase
          .from("attribute_point_ledger")
          .select("id, source, points_awarded, pool, reason, status, created_at, sealed_at, reversed_at")
          .eq("character_id", viewerCharacter.id)
          .order("created_at", { ascending: false })
          .limit(30)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase
      ? supabase
          .from("attribute_point_ledger")
          .select("points_awarded")
          .eq("character_id", viewerCharacter.id)
          .gt("points_awarded", 0)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase ? supabase.rpc("weeks_showed_up", { p_character_id: viewerCharacter.id }) : Promise.resolve({ data: null }),
    viewerCharacter.inducted_at && supabase
      ? supabase.rpc("recent_show_up_days", { p_character_id: viewerCharacter.id })
      : Promise.resolve({ data: null }),
    supabase
      ? supabase.rpc("character_impact", { p_character_id: viewerCharacter.id }).then((result) => result.data)
      : Promise.resolve(null),
    supabase
      ? supabase.rpc("build_mobility", { p_character_id: viewerCharacter.id }).then((result) => result.data)
      : Promise.resolve(null),
    supabase
      ? supabase
          .from("character_buffs")
          .select("id, status, buff_id, buff_catalog(name, duration)")
          .eq("character_id", viewerCharacter.id)
          .eq("status", "active")
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase
      ? supabase
          .from("character_npcs")
          .select("id, name, relationship, likeness, status, review_note")
          .eq("character_id", viewerCharacter.id)
          .order("created_at", { ascending: false })
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewerCharacter.constitution_goal_id
      ? supabase
          .from("constitution_goal_weeks")
          .select("week_start, option_id")
          .eq("character_id", viewerCharacter.id)
          .eq("week_start", weekStart)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase && viewerCharacter.level === 3
      ? supabase
          .from("goals")
          .select("id", { count: "exact", head: true })
          .eq("character_id", viewerCharacter.id)
          .not("parent_id", "is", null)
          .not("completed_at", "is", null)
      : Promise.resolve(null),
    supabase
      ? supabase
          .from("grew_up_requests")
          .select("id, kind, option_id, note, status, requester_character_id, partner_character_id")
          .or(`requester_character_id.eq.${viewerCharacter.id},partner_character_id.eq.${viewerCharacter.id}`)
          .in("status", ["pending", "approved"])
          .limit(1)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase ? signedPortraitUrl(supabase, viewerCharacter.portrait_url) : Promise.resolve(null),
  ]);
  const character = ((sheetResult.data as CharacterRow | null) ?? viewerCharacter) as CharacterRow;
  const heldRows = supabase
    ? (
        await supabase
          .from("character_items")
          .select("quantity, equipped, content_items(name)")
          .eq("character_id", character.id)
      ).data
    : [];
  const sheetInventory = supabase
    ? await loadSheetInventory(supabase, { id: character.id, squad_id: character.squad_id, play: character.play })
    : null;
  const heldItems = (heldRows ?? []).flatMap((row) => {
    const item = row.content_items as { name?: string } | { name?: string }[] | null;
    const name = Array.isArray(item) ? item[0]?.name : item?.name;
    if (!name) return [];
    return [{ name, quantity: Number(row.quantity) || 0, equipped: Boolean(row.equipped) }];
  });
  const earned = (earnedRows ?? []).reduce((sum, row) => sum + Number(row.points_awarded), 0);
  const pace = allowanceFor(viewer.week, earned);
  const impact = impactResult;
  const mobility = mobilityResult;
  const provisional = Array.isArray(mobility?.provisional) ? mobility.provisional : [];
  const ready = Array.isArray(mobility?.ready) ? mobility.ready : [];
  const locked = Array.isArray(mobility?.locked) ? mobility.locked : [];
  const increases = Array.isArray(impact?.affordable_increases) ? impact.affordable_increases : [];
  const scores = {
    strength: character.strength,
    dexterity: character.dexterity,
    constitution: character.constitution,
    intelligence: character.intelligence,
    wisdom: character.wisdom,
    charisma: character.charisma,
  };
  const goalMark = goalMarkResult.data;
  const goalChoice = constitutionGoalOption(character.constitution_goal_id);
  const initiative = constitutionInitiative({
    dexModifier: 0,
    ready: constitutionBankReady({
      score: character.constitution,
      unspent: character.constitution_points,
      scoreMin: viewer.config?.con_goal_score_min ?? CON_GOAL_SCORE_MIN_DEFAULT,
    }),
    current: constitutionGoalCurrent({
      choiceId: character.constitution_goal_id ?? null,
      markedWeek: goalMark && goalMark.option_id === character.constitution_goal_id ? goalMark.week_start : null,
      weekStart,
    }),
    condition: goalChoice?.condition ?? null,
  });
  const shared = (grewUp ?? [])[0] as
    | {
        id: string;
        kind: string;
        option_id: string;
        note: string;
        status: string;
        requester_character_id: string;
        partner_character_id: string | null;
      }
    | undefined;
  return (
    <Page mark={false}>
      {params?.welcomed ? <Notice>Welcome to Bleakspire, recruit.</Notice> : null}
      <CharacterSheet initialTab={initialTab}
        heldItems={heldItems}
        sheetInventory={sheetInventory}
        staff={isStaff(viewer.role)}
        portraitSrc={portraitSrc}
        name={character.name}
        classLabel={`${character.rank} · ${character.class ?? "Not yet inducted"}`}
        level={character.level}
        scores={scores}
        hp={character.sheet?.hp ?? preInductionHp({
          constitution: character.constitution,
          species: character.species,
          originWord: character.origin_word,
          originFeat: character.origin_feat,
          humanFeat: character.human_feat,
        })}
        skillId={character.profession_skill}
        skillIds={characterSkillIds(character)}
        alsoTrained={alsoTrainedLabels(character)}
        characterId={character.id}
        combat={combatFor(character, {
          initiativeExtra: initiative.note ? initiative.total : 0,
          initiativeNote: initiative.note,
        })}
        acOverride={null}
        speedOverride={null}
        saves={character.sheet?.saves ?? null}
        recordedSkills={character.sheet?.skills ?? null}
        recordedAttacks={character.sheet?.attacks ?? null}
        recordedFeatures={character.sheet?.features ?? null}
        recordedSpells={character.sheet?.spells ?? null}
        recordedFeats={character.sheet?.feats ?? null}
        conflicts={character.seed_flags ?? null}
        levelFourCompleted={stepQuery && !stepQuery.error ? (stepQuery.count ?? 0) : null}
        levelFourRequired={viewer.config?.level_four_steps_required ?? LEVEL_FOUR_STEPS_DEFAULT}
        initiativeBonus={initiative.note ? initiative.total : 0}
        initiativeNote={initiative.note}
        conditionLabel={initiative.note ? (goalChoice?.condition ?? null) : null}
        subclass={
          character.level >= 3
            ? {
                name: character.subclass_name ?? null,
                features: character.subclass_features ?? null,
                spells: character.subclass_spells ?? null,
              }
            : null
        }
        milestone={
          <p>
            Level {viewer.config?.level_after_adventure_1 ?? 2} opens at week {viewer.config?.level_two_week ?? 16}. Level{" "}
            {viewer.config?.level_after_adventure_2 ?? 3} opens at week {viewer.config?.level_three_week ?? 32}. Staff
            record one step at a time. Nothing levels by itself, and a milestone does not lower a level.
          </p>
        }
        features={
          <>
            <p>
              {character.rank}
              {character.class || character.inducted_at ? ` · level ${character.level}` : ""}
              {character.species ? ` · ${speciesLabel(character.species)}` : ""}
            </p>
            <p>
              {backgroundLabel(character.background_id, character.profession)}
              {[character.origin_feat, character.human_feat].filter(Boolean).length > 0
                ? ` · ${[character.origin_feat, character.human_feat].filter(Boolean).map((feat) => featLabel(feat)).join(" · ")}`
                : ""}
            </p>
            {character.class || character.inducted_at ? null : (
              <p className="text-mute">
                Before induction, HP is {preInductionHp({
                  constitution: character.constitution,
                  species: character.species,
                  originWord: character.origin_word,
                  originFeat: character.origin_feat,
                  humanFeat: character.human_feat,
                })}.
              </p>
            )}
          </>
        }
        progress={
          <>
        <Panel>
        <p>Growth is what your work earns. You place it on an ability. Your coach seals it in person.</p>
        <p>{weeksShowedUpLabel(typeof weeksUp.data === "number" ? weeksUp.data : 0)}</p>
        {character.inducted_at && typeof recentDays.data === "number" ? (
          <p>{recentDays.data} of last 7</p>
        ) : null}
        <GrowthSlots
          rows={(ledger ?? []).map((row) => ({
            pool: row.pool,
            sealedAt: row.sealed_at ?? null,
            amount: Number(row.points_awarded),
            reversedAt: row.reversed_at ?? null,
          }))}
        />
        <p>
          Growth ready · Workouts {character.physical_points} · Nutrition and sleep {character.constitution_points} ·
          Mental {character.mental_points} · Social {character.social_points ?? 0} · Attendance {character.free_points ?? 0}
        </p>
        <p className="text-mute">What you have not placed stays ready. A DM or trainer confirms a change in person. It stays when the next session starts.</p>
        <div>
          <p className="font-bold">Not final yet: see your DM or coach to lock these in</p>
          {provisional.length === 0 ? <p className="text-mute">Nothing is waiting.</p> : null}
          {provisional.map((row: { ability: string; pool: string; amount: number }) => (
            <p key={`provisional-${row.ability}-${row.pool}`}>
              {abilityLabel(row.ability)} · {row.amount} · {BANK[row.pool] ?? row.pool}
            </p>
          ))}
        </div>
        <div>
          <p className="font-bold">Ready to move</p>
          {ready.length === 0 ? <p className="text-mute">Nothing final is still movable.</p> : null}
          {ready.map((row: { ability: string; pool: string; amount: number }) => (
            <p key={`ready-${row.ability}-${row.pool}`}>
              {abilityLabel(row.ability)} · {row.amount} · {BANK[row.pool] ?? row.pool}
            </p>
          ))}
        </div>
        <div>
          <p className="font-bold">Locked</p>
          {locked.length === 0 ? <p className="text-mute">Nothing has locked yet.</p> : null}
          {locked.map((row: { ability: string; amount: number }) => (
            <p key={row.ability}>
              {abilityLabel(row.ability)} · {row.amount} · set when this session started
            </p>
          ))}
        </div>
      </Panel>
      <Panel title="Raise an ability">
        {increases.map((increase: { ability: string; to: number; cost: number; pool: string; from_pool?: number; from_free?: number }) => {
          const next = { ...scores, [increase.ability]: increase.to };
          return (
            <ResultForm
              key={`${increase.ability}-${increase.to}`}
              action={spendIncrease}
              submit={`Raise ${abilityLabel(increase.ability)} · costs ${increase.cost} Growth`}
            >
              <input type="hidden" name="character_id" value={character.id} />
              {ABILITIES.map((ability) => (
                <input key={ability} type="hidden" name={ability} value={next[ability]} />
              ))}
              <p className="text-sm text-mute">
                From {increaseBankLabel(increase, BANK)} · {abilityLabel(increase.ability)} {scores[increase.ability as AbilityName]} to{" "}
                {increase.to} · costs {increase.cost} Growth
              </p>
            </ResultForm>
          );
        })}
      </Panel>
      <details className="border border-steel p-4">
        <summary className="tap-target">History</summary>
      <Panel title="Record">
        <p className="text-mute">Level changes are recorded by staff. This sheet has no control that raises your level.</p>
        {(audit ?? []).length === 0 ? <p className="text-mute">No induction or level entries yet.</p> : null}
        <ul>
          {(audit ?? []).map((row) => (
            <li key={row.id}>
              {row.kind} {row.from_value ?? "blank"} to {row.to_value ?? "blank"} <span className="text-mute">{row.reason}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Record of changes">
        {(ledger ?? []).length === 0 ? <p className="text-mute">No entries yet.</p> : null}
        <ul className="flex flex-col gap-2">
          {(ledger ?? []).map((row) => (
            <li key={row.id}>
              {SOURCE[row.source] ?? row.source}
              {row.pool ? ` · ${BANK[row.pool] ?? row.pool}` : ""}{" "}
              {row.points_awarded > 0 ? `+${row.points_awarded}` : row.points_awarded}{" "}
              <span className="text-mute">{row.reason}</span>
            </li>
          ))}
        </ul>
      </Panel>
      </details>
      <Panel title="Active buffs">
        {(buffs ?? []).length === 0 ? <p className="text-mute">No active buffs.</p> : null}
        {(buffs ?? []).map((buff) => {
          const catalog = Array.isArray(buff.buff_catalog) ? buff.buff_catalog[0] : buff.buff_catalog;
          return (
            <div key={buff.id}>
              <p>
                {catalog?.name ?? buff.buff_id}
                {catalog?.duration === "one_use" ? " · one use" : " · this session"}
              </p>
              {catalog?.duration === "one_use" ? (
                <ResultForm action={useBuff} submit="Mark used">
                  <input type="hidden" name="buff_row_id" value={buff.id} />
                </ResultForm>
              ) : null}
            </div>
          );
        })}
      </Panel>
      <Panel title="Target scores">
        <p className="text-mute">The scores you are aiming for. Your DM can read them. You choose every increase.</p>
        <ResultForm action={saveBuildPlan} submit="Save target scores">
          <input type="hidden" name="character_id" value={character.id} />
          {ABILITIES.map((ability) => (
            <label key={ability}>
              {LABELS[ability]}
              <input name={ability} inputMode="numeric" defaultValue={scores[ability]} />
            </label>
          ))}
        </ResultForm>
      </Panel>
      <Panel title="Notes">
        <ResultForm action={saveNotes} submit="Save notes">
          <textarea name="notes" defaultValue={character.notes ?? ""} />
        </ResultForm>
      </Panel>
          </>
        }
        inventory={<GearInventory play={character.play} />}
        npcs={
          <>
            <NpcForm characterId={character.id} />
            {(npcs ?? []).map((npc) => (
              <article key={npc.id} className="border border-steel p-3">
                <p>
                  {npc.name} · {npc.status === "approved" ? "Approved" : npc.status === "pending" ? "Pending" : "Draft"}
                </p>
                {npc.status !== "approved" ? <p>Pending: your DM will review this</p> : <p>Approved. This is canon for the Company.</p>}
                <p className="text-mute">{npc.relationship}</p>
                <p>{npc.likeness}</p>
                {npc.review_note ? <p className="text-mute">{npc.review_note}</p> : null}
                {npc.status !== "approved" ? (
                  <NpcForm
                    characterId={character.id}
                    npcId={npc.id}
                    initialName={npc.name}
                    initialRelationship={npc.relationship}
                    initialLikeness={npc.likeness}
                  />
                ) : null}
              </article>
            ))}
          </>
        }
      />
      <Panel title="This week">
        <p>
          {pace.behind ? "Catch-up is on: you can count a little more this week." : "On pace."} This week, {pace.weeklyCap} can count, and {pace.poolCap} from one
          kind of work.
        </p>
        <p className="text-mute">A session you attend counts as 2 outside that.</p>
      </Panel>
      <PortraitForm hasPortrait={Boolean(character.portrait_url)} />
      <GrewUpForm
        request={
          shared
            ? {
                id: shared.id,
                kind: shared.kind,
                optionId: shared.option_id,
                note: shared.note,
                status: shared.status,
                mine: true,
              }
            : null
        }
      />
    </Page>
  );
}
