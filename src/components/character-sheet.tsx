"use client";

import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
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
import { AttackList, GearCombat, OverviewCombat, QuickActions, RestPanel, StoryCombat } from "@/components/sheet-combat";
import { ABILITIES, type AbilityName } from "@/lib/rules/starting-array";
import { DetailDrawer } from "@/components/sheet/detail-drawer";
import { HpPanel } from "@/components/sheet/hp-panel";
import { SHEET_TABS } from "@/components/sheet/tabs";
import { Portrait } from "@/components/portrait";
import { RollPanel, type RollRequest } from "@/components/sheet/roll-panel";
import { InventoryPanel } from "@/components/sheet/inventory-panel";
import { DowntimePanel } from "@/components/sheet/downtime-panel";
import type { SheetInventory } from "@/lib/inventory-load";
import { DEFAULT_INVENTORY_SETTINGS, type SheetItem } from "@/lib/rules/inventory";
import { purseFromPlay } from "@/lib/rules/coins";
import { LOCKED_DOWNTIME_TIERS } from "@/lib/rules/downtime";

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

type Drawer =
  | { kind: "hp" }
  | { kind: "rest" }
  | { kind: "attack"; key: string }
  | { kind: "spell"; name: string; text: string; level?: number }
  | { kind: "action"; name: string; text: string }
  | { kind: "stat"; title: string; detail: string }
  | { kind: "roll"; request: RollRequest };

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
  heldItems = [],
  sheetInventory = null,
  staff = false,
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
  heldItems?: { name: string; quantity: number; equipped: boolean }[];
  sheetInventory?: SheetInventory | null;
  staff?: boolean;
}) {
  const [tab, setTab] = useState(initialTab);
  const [seenTab, setSeenTab] = useState(initialTab);
  if (initialTab !== seenTab) {
    setSeenTab(initialTab);
    setTab(initialTab);
  }
  const [roll, setRoll] = useState<RollRequest | null>(null);
  const [draft, setDraft] = useState<PlayState | null>(null);
  const [drawer, setDrawer] = useState<Drawer | null>(null);
  const [actionFilter, setActionFilter] = useState<"all" | "action" | "bonus" | "reaction">("all");
  const [itemRows, setItemRows] = useState<SheetItem[] | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [addingAttack, setAddingAttack] = useState(false);
  useEffect(() => {
    const onScroll = () => setCollapsed(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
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
  const currentHp = math ? (math.play.currentHp ?? math.currentHp) : hp;
  const shownAc = math?.ac ?? ac;
  const shownSpeed = math?.speed ?? speed;
  const shownInit = math ? math.initiative : dex + initiativeBonus;
  const shownProf = math?.proficiency ?? bonus;

  function show(index: number) {
    setTab((index + SHEET_TABS.length) % SHEET_TABS.length);
  }

  function onKeys(event: KeyboardEvent<HTMLDivElement>) {
    const index = Number((event.target as HTMLElement).dataset.index);
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta || !Number.isInteger(index)) return;
    event.preventDefault();
    const next = (index + delta + SHEET_TABS.length) % SHEET_TABS.length;
    show(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  function offer(expression: string, nextCrit = 0, label = "Roll", breakdown = expression) {
    const request = { label, expression, breakdown, critMin: nextCrit };
    setRoll(request);
    setDrawer({ kind: "roll", request });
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

  function skillMod(skill: (typeof SHEET_SKILLS)[number]): number {
    return skillModifier({
      abilityMod: abilityModifier(scores[skill.ability]),
      trained: trainedSkill(skill),
      expert: (math?.play.expertiseIds ?? []).includes(skill.id),
      proficiency: math?.proficiency ?? bonus,
      exhaustion: math?.play.exhaustion ?? 0,
    });
  }

  const investigation = SHEET_SKILLS.find((skill) => skill.id === "investigation");
  const insight = SHEET_SKILLS.find((skill) => skill.id === "insight");
  const openAttack = math?.attacks.find((attack) => attack.key === (drawer?.kind === "attack" ? drawer.key : ""));

  const stats = (
    <div className="sheet-doc sheet-stats">
      <article className="paper sheet-abilities">
        {math?.classWarning ? (
          <p className="sheet-alert" role="alert">
            {math.classWarning}
          </p>
        ) : null}
        {conditionLabel && conditionTermId(conditionLabel) ? (
          <p>
            <Term id={conditionTermId(conditionLabel) ?? "initiative"} className="condition-chip">
              {conditionLabel}
            </Term>
          </p>
        ) : initiativeNote && !math ? (
          <p className="sheet-note">{initiativeNote}</p>
        ) : null}
        {saves && saves.length > 0 && !math ? (
          <p className="sheet-note">
            <Term id="saves">Saves {saves.join(", ")}</Term>
          </p>
        ) : null}
        {toward ? <p className="sheet-note">Toward level 4 · {toward.label}</p> : null}
        <ul className="crest-grid">
          {ABILITIES.map((ability) => {
            const crest = CRESTS[ability];
            const modifier = abilityModifier(scores[ability]);
            return (
              <li key={ability} className="crest">
                <Term id={crest.id} className="crest-name" label={crest.label}>
                  <span className="crest-full">{crest.label}</span>
                  <span className="crest-short" aria-hidden="true">
                    {crest.id.toUpperCase()}
                  </span>
                </Term>
                <button
                  type="button"
                  className="crest-tap"
                  aria-label={`Roll ${crest.label}`}
                  onClick={() =>
                    offer(
                      checkExpression(modifier),
                      0,
                      crest.label,
                      `${crest.label} ${scores[ability]} · modifier ${formatModifier(modifier)}`,
                    )
                  }
                >
                  <div className="crest-mod">{formatModifier(modifier)}</div>
                  <div className="crest-score">{scores[ability]}</div>
                </button>
              </li>
            );
          })}
        </ul>
      </article>
      {math ? (
        <article className="paper">
          <h3 className="sheet-abilities-title">Saving throws</h3>
          <ul className="save-grid">
            {math.saves.map((save) => (
              <li key={save.id}>
                <button
                  type="button"
                  className="skill-row save-tap"
                  onClick={() =>
                    offer(
                      checkExpression(save.modifier),
                      0,
                      `${save.label} save`,
                      `${save.label} save ${formatModifier(save.modifier)}${save.proficient ? " · proficient" : ""}`,
                    )
                  }
                >
                  <span>
                    {save.proficient ? <span className="trained-pill">Proficient</span> : null} {save.label}
                  </span>
                  <span className="skill-mod">{formatModifier(save.modifier)}</span>
                </button>
              </li>
            ))}
          </ul>
        </article>
      ) : null}
      <article className="paper">
        <h3 className="sheet-abilities-title">Skills</h3>
        {ABILITIES.map((ability) => {
          const rows = SHEET_SKILLS.filter((skill) => skill.ability === ability);
          if (rows.length === 0) return null;
          return (
            <section key={ability} className="skill-group">
              <ul>
                {rows.map((skill) => {
                  const mod = skillMod(skill);
                  const expression = checkExpression(mod);
                  return (
                    <li key={skill.id} className={trainedSkill(skill) ? "skill-row trained" : "skill-row"}>
                      <span>
                        {skillLabel(skill.id)}
                        {trainedSkill(skill) ? <span className="trained-pill">Trained</span> : null}
                        {skill.id === "athletics" && math?.remarkableAthlete ? <span className="trained-pill">Advantage</span> : null}
                      </span>
                      <span className="skill-mod">{formatModifier(mod)}</span>
                      <button
                        type="button"
                        className="roll-btn"
                        onClick={() =>
                          offer(expression, 0, skillLabel(skill.id), `${skillLabel(skill.id)} ${formatModifier(mod)}`)
                        }
                      >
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
      <article className="paper">
        <h3 className="sheet-abilities-title">Passive senses</h3>
        <ul className="save-grid">
          <li className="save-row">
            <span>Passive Perception</span>
            <span className="skill-mod">{math ? math.passivePerception : 10 + abilityModifier(scores.wisdom)}</span>
          </li>
          {investigation ? (
            <li className="save-row">
              <span>Passive Investigation</span>
              <span className="skill-mod">{10 + skillMod(investigation)}</span>
            </li>
          ) : null}
          {insight ? (
            <li className="save-row">
              <span>Passive Insight</span>
              <span className="skill-mod">{10 + skillMod(insight)}</span>
            </li>
          ) : null}
        </ul>
        {math ? <p className="sheet-note">{math.passiveDetail}</p> : null}
      </article>
      {math ? (
        <StoryCombat
          math={math}
          species={combat?.species ?? null}
          speciesOption={combat?.speciesOption ?? null}
          onPlay={writePlay}
          showFeatures={false}
          showTraining
          showSpells={false}
        />
      ) : null}
    </div>
  );

  const actions = (
    <div className="flex flex-col gap-3 sheet-doc">
      <div className="action-filters" role="group" aria-label="Action filter">
        {(
          [
            ["all", "All"],
            ["action", "Action"],
            ["bonus", "Bonus"],
            ["reaction", "Reaction"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={actionFilter === id ? "is-on" : undefined}
            aria-pressed={actionFilter === id}
            onClick={() => setActionFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <article className="paper">
        <h3 className="sheet-abilities-title">Attacks</h3>
        <p className="attack-head" aria-hidden="true">
          <span>Attack</span>
          <span>Hit</span>
        </p>
        {actionFilter === "all" || actionFilter === "action" ? (
        math ? (
          <AttackList
            math={math}
            onOpen={(key) => setDrawer({ kind: "attack", key })}
            onRoll={(expression) => offer(expression, math.critMin)}
          />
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
        )
        ) : null}
      </article>
      {math ? (
        <article className="paper">
          <h3 className="sheet-abilities-title">Custom attacks</h3>
          {math.play.customAttacks.map((attack) => (
            <p key={attack.name}>
              {attack.name} · {attack.range} · {formatModifier(attack.toHit)} · {attack.damage}
            </p>
          ))}
          {readOnly ? null : addingAttack ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const name = String(data.get("attack_name") ?? "").trim();
                const toHit = Number(data.get("attack_hit") ?? 0);
                if (!name) return;
                writePlay({
                  ...math.play,
                  customAttacks: [...math.play.customAttacks, { name, toHit, damage: String(data.get("attack_damage") ?? ""), range: String(data.get("attack_range") ?? "5 ft") }].slice(0, 12),
                });
                setAddingAttack(false);
              }}
            >
              <input name="attack_name" placeholder="Attack name" aria-label="Custom attack name" />
              <input name="attack_hit" inputMode="numeric" placeholder="To hit" aria-label="Custom attack to hit" />
              <input name="attack_damage" placeholder="Damage" aria-label="Custom attack damage" />
              <input name="attack_range" placeholder="Range" aria-label="Custom attack range" />
              <button type="submit" className="secondary">Add attack</button>
            </form>
          ) : (
            <button type="button" className="secondary" onClick={() => setAddingAttack(true)}>
              Add custom attack
            </button>
          )}
        </article>
      ) : null}
      {math ? (
        <QuickActions
          math={math}
          onPlay={writePlay}
          filter={actionFilter}
          onOpen={(item) => setDrawer({ kind: "action", name: item.name, text: item.text })}
        />
      ) : null}
      {math ? (
        <article className="paper">
          <OverviewCombat
            math={math}
            species={combat?.species ?? null}
            onPlay={writePlay}
            tuckCombat={!combat?.inducted || level <= 1}
            showHpFields={false}
            showRests={false}
            showSaves={false}
            showCounters
          />
        </article>
      ) : null}
      {math && math.masteryLimit > 0 ? (
        <article className="paper">
          <h3>Weapon Mastery</h3>
          {math.masteryOpen ? (
            <p className="sheet-alert" role="status">
              Choose {math.masteryLimit} weapon masteries. None are chosen yet.
            </p>
          ) : (
            <p className="sheet-note">Choose {math.masteryLimit}. You can swap one after a long rest.</p>
          )}
          <ul className="save-grid">
            {math.weaponChoices
              .filter((weapon) => weapon.id !== "unarmed" && weapon.id !== "improvised")
              .map((weapon) => {
                const on = math.play.masteryIds.includes(weapon.id);
                return (
                  <li key={`m-${weapon.id}`}>
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => {
                          if (on) {
                            writePlay({ ...math.play, masteryIds: math.play.masteryIds.filter((id) => id !== weapon.id) });
                            return;
                          }
                          const next = [...math.play.masteryIds, weapon.id].slice(-math.masteryLimit);
                          writePlay({ ...math.play, masteryIds: next });
                        }}
                      />
                      {weapon.name}
                    </label>
                  </li>
                );
              })}
          </ul>
        </article>
      ) : null}
    </div>
  );

  const spells = (
    <div className="flex flex-col gap-3 sheet-doc">
      {math?.spells || (math?.otherSpells.length ?? 0) > 0 ? (
        <StoryCombat
          math={math!}
          species={combat?.species ?? null}
          speciesOption={combat?.speciesOption ?? null}
          onPlay={writePlay}
          showFeatures={false}
          showTraining={false}
          showSpells
          onOpenSpell={(spell) => setDrawer({ kind: "spell", name: spell.name, text: spell.text, level: spell.level })}
        />
      ) : (recordedSpells ?? []).length > 0 ? (
        <article className="paper">
          <h3>Spells</h3>
          {(recordedSpells ?? []).map((spell) => (
            <button
              key={spell}
              type="button"
              className="feature-open"
              onClick={() => setDrawer({ kind: "spell", name: spell, text: "Named on your card." })}
            >
              {spell}
            </button>
          ))}
        </article>
      ) : (
        <article className="paper">
          <EmptyState title="No spells on this sheet">
            <p>Spellcasting arrives with a class that prepares spells.</p>
          </EmptyState>
        </article>
      )}
      {math && level >= 3 && subclass?.spells ? (
        <article className="paper">
          <h3>Notes from the DM</h3>
          <p>Spells: {subclass.spells}</p>
        </article>
      ) : null}
      {math && !readOnly ? (
        <article className="paper">
          <h3 className="sheet-abilities-title">Granted and custom spells</h3>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const name = String(data.get("spell_name") ?? "").trim();
              if (!name) return;
              writePlay({ ...math.play, grantedSpells: [...math.play.grantedSpells, name].slice(0, 20) });
              event.currentTarget.reset();
            }}
          >
            <input name="spell_name" placeholder="Granted spell" aria-label="Granted spell name" />
            <button type="submit" className="secondary">Add granted spell</button>
          </form>
        </article>
      ) : null}
    </div>
  );

  const liveInventory: SheetInventory = {
    settings: sheetInventory?.settings ?? DEFAULT_INVENTORY_SETTINGS,
    coins: sheetInventory?.coins ?? purseFromPlay(math?.play ?? { cp: 0, sp: 0, gp: 0 }),
    items: itemRows ?? sheetInventory?.items ?? heldItems.map((item, index) => ({
      id: `held-${index}`,
      name: item.name,
      quantity: item.quantity,
      equipped: item.equipped,
      attuned: false,
      containerId: null,
      status: "held",
      source: "srd-5.2" as const,
      kind: "mundane" as const,
      weight: 0,
      requiresAttunement: false,
      container: false,
      armorId: null,
      weaponId: null,
      shield: false,
    })),
    catalog: sheetInventory?.catalog ?? [],
    notes: sheetInventory?.notes ?? math?.play.gear ?? [],
    requests: sheetInventory?.requests ?? [],
    holdings: sheetInventory?.holdings ?? null,
    downtime: sheetInventory?.downtime ?? 0,
    downtimeReserved: sheetInventory?.downtimeReserved ?? 0,
    goals: sheetInventory?.goals ?? [],
    downtimeRequests: sheetInventory?.downtimeRequests ?? [],
    tiers: sheetInventory?.tiers ?? LOCKED_DOWNTIME_TIERS,
    goalAwardsThisWeek: sheetInventory?.goalAwardsThisWeek ?? 0,
  };

  const gear = (
    <div className="flex flex-col gap-3 sheet-doc">
      {math ? (
        <InventoryPanel
          characterId={characterId}
          inventory={liveInventory}
          play={math.play}
          strength={scores.strength}
          species={combat?.species ?? null}
          readOnly={readOnly}
          onPlay={writePlay}
          onItems={setItemRows}
        />
      ) : null}
      <article className="paper">
        {math ? (
          <GearCombat
            math={math}
            onPlay={writePlay}
            onRoll={(expression) => offer(expression, math.critMin)}
            readOnly={readOnly}
            showAttacks={false}
            showPurse={false}
          />
        ) : (
          <EmptyState title="No kit chosen yet">
            <p>Armor and weapons sit here once the table card is open.</p>
          </EmptyState>
        )}
      </article>
    </div>
  );

  const downtime = (
    <DowntimePanel characterId={characterId} characterName={name} inventory={liveInventory} readOnly={readOnly} staff={staff} />
  );

  const featuresPanel = (
    <div className="flex flex-col gap-3 sheet-doc">
      {math ? (
        <StoryCombat
          math={math}
          species={combat?.species ?? null}
          speciesOption={combat?.speciesOption ?? null}
          onPlay={writePlay}
          showFeatures
          showTraining={false}
          showSpells={false}
        />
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
        <h3>Background and notes</h3>
        <div>{features}</div>
      </article>
      <article className="paper">
        <h3>Company record</h3>
        {(recordedFeatures ?? []).map((feature) => (
          <p key={feature}>{feature}</p>
        ))}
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
      </article>
      <article className="paper">
        <h3>People you have met</h3>
        <div>{npcs}</div>
      </article>
    </div>
  );

  const growthPanel = (
    <div className="flex flex-col gap-3">
      {showsMilestoneLevels(level) && milestone ? <article className="paper">{milestone}</article> : null}
      {toward ? (
        <article className="paper">
          <p className="eyebrow">Toward level 4</p>
          <p className="progress-fraction">{toward.label}</p>
          <p>Completed short-term goals.</p>
        </article>
      ) : null}
      <div>{progress}</div>
    </div>
  );

  const panels = [stats, actions, spells, gear, featuresPanel, downtime, growthPanel];

  return (
    <div className={`span-all flex flex-col gap-4 sheet-play${readOnly ? " is-readonly" : ""}`}>
      <div className={`sheet-chrome${collapsed ? " is-collapsed" : ""}`}>
      <div className="sheet-sticky" data-tour="character">
        <div className="sheet-sticky-id">
          <div className="portrait-frame sheet-sticky-portrait">
            <Portrait src={portraitSrc} />
          </div>
          <div>
            <p className="sheet-sticky-name">{name}</p>
            <p className="sheet-sticky-level">
              Level {math ? math.shownLevel : level}
              {math ? ` · ${math.rankLine}` : ` · ${classLabel}`}
            </p>
          </div>
          {characterId && !readOnly ? (
            <p className="sheet-note" role="status">
              {saveState === "saving" ? "Saving" : saveState === "saved" ? "Saved" : saveState === "error" ? "Could not save yet" : "Changes save on their own"}
            </p>
          ) : null}
        </div>
        {math ? (
          <div className="sheet-status-row">
            <button
              type="button"
              className={math.play.inspiration ? "secondary is-on" : "secondary"}
              aria-pressed={math.play.inspiration}
              onClick={() => writePlay({ ...math.play, inspiration: !math.play.inspiration })}
            >
              Inspiration
            </button>
            <button type="button" className="secondary" onClick={() => setDrawer({ kind: "hp" })}>
              Conditions
            </button>
            <button type="button" className="secondary" onClick={() => setDrawer({ kind: "rest" })}>
              Rest
            </button>
          </div>
        ) : null}
        <button
          type="button"
          className="hp-bar"
          aria-label={`HP ${currentHp} of ${math?.maxHp ?? hp}${math && math.play.tempHp > 0 ? `, ${math.play.tempHp} temporary` : ""}`}
          style={{ ["--hp-fill" as string]: `${Math.max(0, Math.min(100, (currentHp / Math.max(1, math?.maxHp ?? hp)) * 100))}%` }}
          onClick={() => (math ? setDrawer({ kind: "hp" }) : undefined)}
        >
          <span className="hp-bar-value">
            {currentHp} / {math?.maxHp ?? hp} HP
          </span>
          {math && math.play.tempHp > 0 ? <span className="hp-bar-temp">{math.play.tempHp} temp</span> : null}
        </button>
        <div className="sheet-sticky-vitals">
          <button
            type="button"
            className="vital-chip"
            title={math?.acDetail}
            onClick={() => setDrawer({ kind: "stat", title: "Armor Class", detail: math?.acDetail ?? `AC ${shownAc}` })}
          >
            <span className="stat-value">{shownAc}</span>
            <span className="stat-sub">AC</span>
          </button>
          <button
            type="button"
            className="vital-chip"
            title={math?.initiativeDetail}
            onClick={() =>
              offer(checkExpression(shownInit), 0, "Initiative", math?.initiativeDetail ?? `Initiative ${formatModifier(shownInit)}`)
            }
          >
            <span className="stat-value">{formatModifier(shownInit)}</span>
            <span className="stat-sub">Init</span>
          </button>
          <button
            type="button"
            className="vital-chip"
            title={math?.speedDetail}
            aria-label={`Speed ${shownSpeed} ft`}
            onClick={() => setDrawer({ kind: "stat", title: "Speed", detail: math?.speedDetail ?? `${shownSpeed} ft` })}
          >
            <span className="stat-value">{shownSpeed}</span>
            <span className="stat-sub">Speed</span>
          </button>
          <div className="vital-chip">
            <span className="stat-value">{formatModifier(shownProf)}</span>
            <span className="stat-sub">Prof</span>
          </div>
        </div>
        {math && (math.play.conditions.length > 0 || math.play.concentration) ? (
          <p className="sheet-status-line">
            {math.play.conditions.join(", ")}
            {math.play.concentration ? ` Concentrating on ${math.play.concentration}.` : ""}
          </p>
        ) : null}
      </div>
      <div role="tablist" aria-label="Sheet sections" className="segmented sheet-tabs" onKeyDown={onKeys}>
        {SHEET_TABS.map((item, index) => (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={tab === index}
            data-index={index}
            data-tour={item.id === "growth" ? "progress" : undefined}
            className={tab === index ? "is-on" : undefined}
            onClick={() => show(index)}
          >
            {item.label}
          </button>
        ))}
      </div>
      </div>
      {panels.map((panel, index) => (
        <section key={SHEET_TABS[index].id} role="tabpanel" aria-label={SHEET_TABS[index].label} hidden={tab !== index}>
          {readOnly ? <fieldset disabled className="sheet-readonly">{panel}</fieldset> : panel}
        </section>
      ))}
      {drawer?.kind === "roll" && roll ? (
        <DetailDrawer title={roll.label} eyebrow="Roll" onClose={() => setDrawer(null)}>
          <RollPanel
            request={roll}
            log={math?.play.rollLog ?? []}
            onLog={(entry) => {
              if (!math) return;
              writePlay({ ...math.play, rollLog: [entry, ...math.play.rollLog].slice(0, 20) });
            }}
          />
        </DetailDrawer>
      ) : null}
      {drawer?.kind === "hp" && math ? (
        <DetailDrawer title="HP" eyebrow={name} onClose={() => setDrawer(null)}>
          <HpPanel math={math} onPlay={writePlay} />
        </DetailDrawer>
      ) : null}
      {drawer?.kind === "rest" && math ? (
        <DetailDrawer title="Rest" eyebrow={name} onClose={() => setDrawer(null)}>
          <RestPanel math={math} species={combat?.species ?? null} current={currentHp} onPlay={writePlay} />
        </DetailDrawer>
      ) : null}
      {drawer?.kind === "attack" && openAttack ? (
        <DetailDrawer title={openAttack.name} eyebrow="Attack" onClose={() => setDrawer(null)}>
          <p>
            {formatModifier(openAttack.toHit)} to hit. {openAttack.damage} {openAttack.type}. {openAttack.range}.
          </p>
          {openAttack.properties ? <p className="sheet-note">{openAttack.properties}</p> : null}
          {openAttack.mastery ? (
            <p>
              {openAttack.mastery}. {openAttack.masteryText}
            </p>
          ) : null}
          {openAttack.note ? <p className="sheet-note">{openAttack.note}</p> : null}
          <div className="pip-row">
            <button
              type="button"
              className="primary"
              onClick={() => {
                offer(openAttack.attackRoll, openAttack.critMin, openAttack.name, `${formatModifier(openAttack.toHit)} to hit · ${openAttack.range}`);
              }}
            >
              Roll attack
            </button>
            {openAttack.damageRoll ? (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  offer(openAttack.damageRoll ?? "1d4", 0, `${openAttack.name} damage`, openAttack.damage);
                }}
              >
                Roll damage
              </button>
            ) : null}
          </div>
        </DetailDrawer>
      ) : null}
      {drawer?.kind === "spell" ? (
        <DetailDrawer title={drawer.name} eyebrow={drawer.level === 0 ? "Cantrip" : drawer.level ? `Level ${drawer.level}` : "Spell"} onClose={() => setDrawer(null)}>
          <p className="sheet-plain">{drawer.text}</p>
          {math?.spells && (drawer.level ?? 0) > 0 ? (
            <div className="pip-row">
              {math.spells.slots
                .filter((slot) => slot.level >= (drawer.level ?? 1))
                .map((slot) => {
                  const left = Math.max(0, slot.total - (math.play.slotsUsed[slot.level - 1] ?? 0));
                  return (
                    <button
                      key={slot.level}
                      type="button"
                      className="secondary"
                      disabled={left < 1}
                      onClick={() => {
                        const used = [...math.play.slotsUsed];
                        while (used.length < slot.level) used.push(0);
                        used[slot.level - 1] = (used[slot.level - 1] ?? 0) + 1;
                        const concentrating = /concentration/i.test(drawer.text);
                        writePlay({
                          ...math.play,
                          slotsUsed: used,
                          concentration: concentrating ? drawer.name : math.play.concentration,
                        });
                        setDrawer(null);
                      }}
                    >
                      Cast at level {slot.level} · {left} left
                    </button>
                  );
                })}
            </div>
          ) : null}
        </DetailDrawer>
      ) : null}
      {drawer?.kind === "action" ? (
        <DetailDrawer title={drawer.name} eyebrow="Action" onClose={() => setDrawer(null)}>
          <p className="sheet-plain">{drawer.text}</p>
        </DetailDrawer>
      ) : null}
      {drawer?.kind === "stat" ? (
        <DetailDrawer title={drawer.title} eyebrow={name} onClose={() => setDrawer(null)}>
          <p className="sheet-plain">{drawer.detail}</p>
        </DetailDrawer>
      ) : null}
    </div>
  );
}
