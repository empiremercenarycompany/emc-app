"use client";

import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { DiceRoller } from "@/components/dice-roller";
import { EmptyState } from "@/components/empty-state";
import { Term } from "@/components/term";
import { attackParts } from "@/lib/rules/attacks";
import { conditionTermId } from "@/lib/rules/constitution-goal";
import { checkExpression } from "@/lib/rules/dice";
import { levelFourProgress, showsLevelFourProgress, showsMilestoneLevels } from "@/lib/rules/level-four";
import { abilityModifier, formatModifier } from "@/lib/rules/modifiers";
import { skillLabel } from "@/lib/rules/skill-names";
import { SHEET_SKILLS, armorClass, proficiencyBonus, walkingSpeed } from "@/lib/rules/sheet";
import { buildCombatSheet, skillModifier, type CombatInput } from "@/lib/rules/sheet-math";
import type { PlayState } from "@/lib/rules/play-state";
import { saveTableCard } from "@/lib/actions/character";
import { GearCombat, OverviewCombat, QuickActions, StoryCombat } from "@/components/sheet-combat";
import { Portrait } from "@/components/portrait";
import { ABILITIES, type AbilityName } from "@/lib/rules/starting-array";

const CRESTS: Record<AbilityName, { id: string; label: string; meaning: string; built: string }> = {
  strength: { id: "str", label: "Strength", meaning: "How hard you can push, pull and lift.", built: "workouts" },
  dexterity: { id: "dex", label: "Dexterity", meaning: "Balance, speed and quick reflexes.", built: "workouts" },
  constitution: {
    id: "con",
    label: "Constitution",
    meaning: "Stamina, and how well you shake off hits.",
    built: "nutrition + sleep",
  },
  intelligence: { id: "int", label: "Intelligence", meaning: "Skill, study, and clear thinking.", built: "mental goals" },
  wisdom: { id: "wis", label: "Wisdom", meaning: "Mindfulness, presence, and steady judgment.", built: "mental goals" },
  charisma: { id: "cha", label: "Charisma", meaning: "How well you connect with people.", built: "social goals" },
};

const TABS = ["Overview", "Skills", "Gear", "Story", "Progress"] as const;

export function CharacterSheet({
  name,
  classLabel,
  level,
  scores,
  hp,
  skillId,
  skillIds = null,
  alsoTrained = null,
  acOverride = null,
  speedOverride = null,
  saves = null,
  recordedSkills = null,
  recordedAttacks = null,
  recordedFeatures = null,
  recordedSpells = null,
  recordedFeats = null,
  conflicts = null,
  features,
  inventory,
  npcs,
  progress,
  levelFourCompleted = null,
  levelFourRequired = null,
  milestone = null,
  initiativeBonus = 0,
  initiativeNote = null,
  conditionLabel = null,
  subclass = null,
  portraitSrc = null,
  initialTab = 0,
  combat = null,
  characterId = null,
  readOnly = false,
}: {
  name: string;
  classLabel: string;
  level: number;
  scores: Record<AbilityName, number>;
  hp: number;
  skillId: string | null;
  skillIds?: string[] | null;
  alsoTrained?: string[] | null;
  acOverride?: number | null;
  speedOverride?: number | null;
  saves?: string[] | null;
  recordedSkills?: string[] | null;
  recordedAttacks?: string[] | null;
  recordedFeatures?: string[] | null;
  recordedSpells?: string[] | null;
  recordedFeats?: string[] | null;
  conflicts?: string[] | null;
  features: ReactNode;
  inventory: ReactNode;
  npcs: ReactNode;
  progress: ReactNode;
  levelFourCompleted?: number | null;
  levelFourRequired?: number | null;
  milestone?: ReactNode;
  initiativeBonus?: number;
  initiativeNote?: string | null;
  conditionLabel?: string | null;
  subclass?: { name: string | null; features: string | null; spells: string | null } | null;
  portraitSrc?: string | null;
  initialTab?: number;
  combat?: CombatInput | null;
  characterId?: string | null;
  readOnly?: boolean;
}) {
  const [tab, setTab] = useState(initialTab);
  const [seenTab, setSeenTab] = useState(initialTab);
  if (initialTab !== seenTab) {
    setSeenTab(initialTab);
    setTab(initialTab);
  }
  const [roll, setRoll] = useState<string | null>(null);
  const [critMin, setCritMin] = useState(0);
  const [draft, setDraft] = useState<PlayState | null>(null);
  const math = combat ? buildCombatSheet({ ...combat, play: draft ?? combat.play }) : null;
  const writePlay = (play: PlayState) => {
    if (!readOnly) setDraft(play);
  };
  const dex = abilityModifier(scores.dexterity);
  const str = abilityModifier(scores.strength);
  const ac = acOverride ?? armorClass(dex);
  const speed = speedOverride ?? walkingSpeed();
  const bonus = proficiencyBonus(level);
  const trained = new Set<string>([...(skillId ? [skillId] : []), ...(skillIds ?? []), ...(math?.play.classSkills ?? [])]);
  const recorded = new Set((recordedSkills ?? []).map((skill) => skill.toLowerCase()));
  const toward =
    showsLevelFourProgress(level) && levelFourCompleted != null
      ? levelFourProgress(levelFourCompleted, levelFourRequired)
      : null;

  function show(index: number) {
    setTab((index + TABS.length) % TABS.length);
  }

  function onKeys(event: KeyboardEvent<HTMLDivElement>) {
    const index = Number((event.target as HTMLElement).dataset.index);
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta || !Number.isInteger(index)) return;
    event.preventDefault();
    const next = (index + delta + TABS.length) % TABS.length;
    show(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  function offer(expression: string, nextCrit = 0) {
    setCritMin(nextCrit);
    setRoll(expression);
  }

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  useEffect(() => {
    if (!characterId || readOnly || !draft) return;
    setSaveState("saving");
    const handle = window.setTimeout(() => {
      void saveTableCard(characterId, draft).then((result) => {
        if ("error" in result && result.error) setSaveState("error");
        else setSaveState("saved");
      });
    }, 700);
    return () => window.clearTimeout(handle);
  }, [characterId, draft, readOnly]);

  function trainedSkill(skill: (typeof SHEET_SKILLS)[number]): boolean {
    return (
      trained.has(skill.id) ||
      recorded.has(skill.name.toLowerCase()) ||
      recorded.has(skillLabel(skill.id).toLowerCase()) ||
      recorded.has(skill.id)
    );
  }

  const overview = (
    <article className="paper sheet-doc">
      {math ? <QuickActions math={math} onPlay={writePlay} /> : null}
      <div className="sheet-id">
        <div className="portrait-frame">
          <Portrait src={portraitSrc} />
        </div>
        <div>
          <h2 className="sheet-name">{name}</h2>
          <p className="sheet-rank">
            {math ? math.rankLine : classLabel}
            {math?.subclassHomebrew ? <span className="trained-pill">Homebrew</span> : null}
          </p>
          <p className="sheet-level">
            Level {math ? math.shownLevel : level}
            {toward ? ` · Toward level 4 · ${toward.label}` : null}
          </p>
        </div>
      </div>
      {math ? (
        <div className="sheet-vitals">
          {math.classWarning ? (
            <p className="sheet-alert" role="alert">
              {math.classWarning}
            </p>
          ) : null}
          <div className="stat-row">
            <div className="stat-chip">
              <div className="stat-value">{math.currentHp}</div>
              <Term id="hp">HP</Term>
              <span className="stat-sub">of {math.maxHp}</span>
            </div>
            <div className="stat-chip" title={math.acDetail}>
              <div className="stat-value">{math.ac}</div>
              <Term id="ac">AC</Term>
              <span className="stat-sub">{math.acDetail}</span>
            </div>
            <div className="stat-chip" title={math.speedDetail}>
              <div className="stat-value">{math.speed} ft</div>
              <Term id="speed">Speed</Term>
              <span className="stat-sub">{math.speedDetail}</span>
            </div>
          </div>
          <div className="stat-row">
            <div className="stat-chip">
              <div className="stat-value">{formatModifier(math.proficiency)}</div>
              <span className="stat-sub">Proficiency</span>
            </div>
            <div className="stat-chip" title={math.initiativeDetail}>
              <div className="stat-value">{formatModifier(math.initiative)}</div>
              <Term id="initiative">Initiative</Term>
              <span className="stat-sub">{math.initiativeDetail}</span>
            </div>
            <div className="stat-chip" title={math.passiveDetail}>
              <div className="stat-value">{math.passivePerception}</div>
              <span className="stat-sub">Passive Perception. {math.passiveDetail}</span>
            </div>
          </div>
          <OverviewCombat
            math={math}
            species={combat?.species ?? null}
            onPlay={writePlay}
            tuckCombat={!combat?.inducted || level <= 1}
          />
          {conditionLabel && conditionTermId(conditionLabel) ? (
            <p>
              <Term id={conditionTermId(conditionLabel) ?? "initiative"} className="condition-chip">
                {conditionLabel}
              </Term>
            </p>
          ) : null}
          {characterId && !readOnly ? (
            <p className="sheet-note" role="status">
              {saveState === "saving" ? "Saving" : saveState === "saved" ? "Saved" : saveState === "error" ? "Could not save yet" : "Changes save on their own"}
            </p>
          ) : null}
        </div>
      ) : (
        <>
      <div className="stat-row">
        {(
          [
            ["hp", String(hp), "HP"],
            ["ac", String(ac), "AC"],
            ["speed", String(speed), "Speed"],
          ] as const
        ).map(([id, value, label]) => (
          <div key={id} className="stat-chip">
            <div className="stat-value">{value}</div>
            <Term id={id}>{label}</Term>
          </div>
        ))}
      </div>
      <p className="sheet-note">
        <Term id="initiative">Initiative {formatModifier(dex + initiativeBonus)}</Term>
        {conditionLabel && conditionTermId(conditionLabel) ? (
          <Term id={conditionTermId(conditionLabel) ?? "initiative"} className="condition-chip">
            {conditionLabel}
          </Term>
        ) : initiativeNote ? (
          <span> · {initiativeNote}</span>
        ) : null}
        {saves && saves.length > 0 ? (
          <>
            {" · "}
            <Term id="saves">Saves {saves.join(", ")}</Term>
          </>
        ) : null}
      </p>
        </>
      )}
      <h3 className="sheet-abilities-title">Your six abilities</h3>
      <p className="sheet-note">Your real life builds these. Tap a name to learn more.</p>
      <ul className="crest-grid">
        {ABILITIES.map((ability) => {
          const crest = CRESTS[ability];
          const modifier = abilityModifier(scores[ability]);
          return (
            <li key={ability} className="crest">
              <Term id={crest.id}>{crest.label}</Term>
              <div className="crest-mod">{formatModifier(modifier)}</div>
              <div className="crest-score">Score {scores[ability]}</div>
              <p>{crest.meaning}</p>
              <span className="built-tag">Built by {crest.built}</span>
            </li>
          );
        })}
      </ul>
    </article>
  );

  const skills = (
    <article className="paper sheet-doc">
      <p className="sheet-note">Trained skills are highlighted. Roll adds your number to a d20.</p>
      {ABILITIES.map((ability) => {
        const crest = CRESTS[ability];
        const rows = SHEET_SKILLS.filter((skill) => skill.ability === ability);
        if (rows.length === 0) return null;
        return (
          <section key={ability} className="skill-group">
            <div className="skill-head">
              <h3>{crest.label}</h3>
              <span>{crest.built}</span>
            </div>
            <ul>
              {rows.map((skill) => {
                const mod = skillModifier({
                  abilityMod: abilityModifier(scores[skill.ability]),
                  trained: trainedSkill(skill),
                  expert: (math?.play.expertiseIds ?? []).includes(skill.id),
                  proficiency: math?.proficiency ?? bonus,
                  exhaustion: math?.play.exhaustion ?? 0,
                });
                const expression = checkExpression(mod);
                return (
                  <li key={skill.id} className={trainedSkill(skill) ? "skill-row trained" : "skill-row"}>
                    <span>
                      {skillLabel(skill.id)}
                      {trainedSkill(skill) ? <span className="trained-pill">Trained</span> : null}
                      {skill.id === "athletics" && math?.remarkableAthlete ? <span className="trained-pill">Advantage</span> : null}
                    </span>
                    <span className="skill-mod">{formatModifier(mod)}</span>
                    <button type="button" className="roll-btn" onClick={() => offer(expression)}>
                      Roll
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {(alsoTrained ?? []).length > 0 ? (
        <p className="sheet-note">Also trained: {(alsoTrained ?? []).join(", ")}</p>
      ) : null}
    </article>
  );

  const gear = (
    <div className="flex flex-col gap-3 sheet-doc">
      <article className="paper">
        {math ? (
          <GearCombat math={math} onPlay={writePlay} onRoll={(expression) => offer(expression, math.critMin)} readOnly={readOnly} />
        ) : (recordedAttacks ?? []).length > 0 ? (
          <ul className="weapon-list">
            {recordedAttacks!.map((attack) => {
              const parts = attackParts(attack);
              return (
                <li key={attack}>
                  <button className="weapon-row" type="button" onClick={() => offer(checkExpression(str))}>
                    <span>{parts.name}</span>
                    {parts.bonus ? <span>{parts.bonus}</span> : null}
                    {parts.damage ? <span>{parts.damage}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState title="No attacks on the sheet yet">
            <p>More attacks arrive at induction.</p>
            <button className="weapon-row" type="button" onClick={() => offer(checkExpression(str))}>
              <span>Unarmed strike</span>
              <span>{checkExpression(str)}</span>
            </button>
          </EmptyState>
        )}
      </article>
      <article className="paper">{inventory}</article>
    </div>
  );

  const story = (
    <div className="flex flex-col gap-3 sheet-doc">
      {math ? (
        <StoryCombat math={math} species={combat?.species ?? null} speciesOption={combat?.speciesOption ?? null} onPlay={writePlay} />
      ) : null}
      {math && level >= 3 && (subclass?.features || subclass?.spells) ? (
        <article className="paper">
          <h3>Notes from the DM</h3>
          {subclass?.features ? <p>{subclass.features}</p> : null}
          {subclass?.spells ? <p>Spells: {subclass.spells}</p> : null}
        </article>
      ) : null}
      {!math && level >= 3 ? (
        <article className="paper">
          <h3>Subclass</h3>
          {subclass?.name ? <p>{subclass.name}</p> : <p className="sheet-note">Your DM records a subclass here.</p>}
          {subclass?.features ? <p>{subclass.features}</p> : null}
          {subclass?.spells ? <p>Spells: {subclass.spells}</p> : null}
        </article>
      ) : null}
      <article className="paper">
        {math ? null : (recordedFeatures ?? []).map((feature) => (
          <p key={feature}>{feature}</p>
        ))}
        {math?.spells || math?.otherSpells.length ? null : (recordedSpells ?? []).length > 0 ? <p>Spells: {(recordedSpells ?? []).join(", ")}</p> : null}
        {math && math.feats.length > 0 ? null : (recordedFeats ?? []).length > 0 ? <p>Feats: {(recordedFeats ?? []).join(", ")}</p> : null}
        {(conflicts ?? []).length > 0 ? (
          <div>
            <p className="font-bold">Recorded conflicts</p>
            {(conflicts ?? []).map((flag) => (
              <p key={flag} className="text-mute">
                {flag}
              </p>
            ))}
          </div>
        ) : null}
        {features}
      </article>
      <article className="paper">{npcs}</article>
    </div>
  );

  const progressPanel = (
    <div className="flex flex-col gap-3">
      {showsMilestoneLevels(level) && milestone ? <article className="paper">{milestone}</article> : null}
      {toward ? (
        <article className="paper">
          <p className="eyebrow">Toward level 4</p>
          <p className="progress-fraction">{toward.label}</p>
          <p>Completed short-term goals.</p>
        </article>
      ) : null}
      {progress}
    </div>
  );

  const panels = [overview, skills, gear, story, progressPanel];

  return (
    <div className={`span-all flex flex-col gap-4${readOnly ? " is-readonly" : ""}`}>
      <div role="tablist" aria-label="Sheet sections" className="segmented" data-tour="character" onKeyDown={onKeys}>
        {TABS.map((label, index) => (
          <button
            key={label}
            role="tab"
            type="button"
            aria-selected={tab === index}
            data-index={index}
            data-tour={label === "Progress" ? "progress" : undefined}
            className={tab === index ? "is-on" : undefined}
            onClick={() => show(index)}
          >
            {label}
          </button>
        ))}
      </div>
      {panels.map((panel, index) => (
        <section key={TABS[index]} role="tabpanel" aria-label={TABS[index]} hidden={tab !== index}>
          {readOnly ? <fieldset disabled className="sheet-readonly">{panel}</fieldset> : panel}
        </section>
      ))}
      {roll ? (
        <section className="card">
          <h2>Roll</h2>
          <DiceRoller initialExpression={roll} critMin={critMin} />
        </section>
      ) : null}
    </div>
  );
}
