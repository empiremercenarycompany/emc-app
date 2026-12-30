"use client";

import { useState } from "react";
import { GAMING_SETS, TOOL_LABELS } from "@/lib/rules/backgrounds";
import { FIGHTING_STYLES } from "@/lib/rules/feat-rules";
import { FIGHTER_KITS, soldierKits } from "@/lib/rules/equipment-kits";
import { applyFighterKit, applySoldierKit, kitPickNeedsConfirm } from "@/lib/rules/kit-apply";
import { rechargeCounters, refundUse, restorePool, spendAmount, spendUse } from "@/lib/rules/feature-uses";
import { formatModifier } from "@/lib/rules/modifiers";
import { FIGHTER_SKILL_IDS, STANDARD_LANGUAGES, takeTwo } from "@/lib/rules/origin-picks";
import type { PlayState } from "@/lib/rules/play-state";
import { hitDieHeal, longRestHitDice } from "@/lib/rules/rests";
import type { CombatSheet } from "@/lib/rules/sheet-math";
import { skillLabel } from "@/lib/rules/skill-names";
import { speciesTraitsAt } from "@/lib/rules/species-traits";
import { ARMORS } from "@/lib/rules/armor";
import { tableFeatureName } from "@/components/sheet/counter-name";

export function patchPlay(play: PlayState, partial: Partial<PlayState>): PlayState {
  return { ...play, ...partial };
}

function selectedWeapons(math: CombatSheet): string[] {
  if (math.play.weaponIds.length > 0) return math.play.weaponIds;
  return math.attacks.map((attack) => attack.weaponId).filter((id): id is string => Boolean(id));
}

function selectedMastery(math: CombatSheet): string[] {
  return math.play.masteryIds;
}

export function OverviewCombat({
  math,
  species,
  onPlay,
  tuckCombat = false,
  showHpFields = true,
  showRests = true,
  showSaves = true,
  showCounters = true,
}: {
  math: CombatSheet;
  species: string | null;
  onPlay: (play: PlayState) => void;
  tuckCombat?: boolean;
  showHpFields?: boolean;
  showRests?: boolean;
  showSaves?: boolean;
  showCounters?: boolean;
}) {
  const play = math.play;
  const [openCondition, setOpenCondition] = useState<string | null>(null);
  const [combatOpen, setCombatOpen] = useState(!tuckCombat);
  const current = play.currentHp ?? math.currentHp;
  return (
    <>
      {math.championBadges ? (
        <p className="sheet-note">
          <span className="trained-pill">Crit 19-20</span> Improved Critical. Remarkable Athlete: advantage on Initiative and Athletics.
        </p>
      ) : null}
      {math.lightningResist ? (
        <p className="sheet-note">
          <span className="trained-pill">Lightning resistance</span> {math.lightningNote}
        </p>
      ) : null}
      {tuckCombat ? (
        <button type="button" className="secondary" aria-expanded={combatOpen} onClick={() => setCombatOpen((open) => !open)}>
          Combat
        </button>
      ) : null}
      {combatOpen && math.focusSaveDc != null ? <p className="sheet-note">Focus Save DC {math.focusSaveDc}.</p> : null}
      {combatOpen && math.vesselSaveDc != null ? <p className="sheet-note">Vessel Save DC {math.vesselSaveDc}.</p> : null}
      {math.dead ? (
        <p className="sheet-alert" role="alert">
          Dead.{play.exhaustion >= 6 ? " Exhaustion level 6." : ""}{play.deathFailures >= 3 ? " Three death save failures." : ""} A rest does not bring you back.
        </p>
      ) : null}
      {showHpFields ? (
        <>
          <div className="sheet-split">
            <label>
              Current HP
              <input
                inputMode="numeric"
                aria-label="Current hit points"
                value={current}
                onChange={(event) => onPlay(patchPlay(play, { currentHp: clamp(event.target.value, 0, math.maxHp) }))}
              />
            </label>
            <label>
              Temporary HP
              <input
                inputMode="numeric"
                aria-label="Temporary hit points"
                value={play.tempHp}
                onChange={(event) => onPlay(patchPlay(play, { tempHp: clamp(event.target.value, 0, 999) }))}
              />
            </label>
            <label>
              Hit dice left
              <span className="sheet-note">
                {math.hitDiceLeft} of {math.hitDiceTotal}
              </span>
            </label>
          </div>
          <p className="sheet-note">
            {math.classKnown
              ? `${math.hitDiceLeft} of ${math.hitDice} left. Spend them on a short rest. A long rest restores every spent hit die.`
              : "Townsperson hit points, before induction. No hit dice yet."}
          </p>
        </>
      ) : null}
      {!showHpFields ? (
        <p className="sheet-note">
          {math.classKnown
            ? `${math.hitDiceLeft} of ${math.hitDice} left. Spend them on a short rest. A long rest restores every spent hit die.`
            : "Townsperson hit points, before induction. No hit dice yet."}
        </p>
      ) : null}
      {showRests && combatOpen ? <RestPanel math={math} species={species} current={current} onPlay={onPlay} /> : null}
      {showCounters ? <FeatureCounters math={math} onPlay={onPlay} /> : null}
      {showSaves ? (
        <>
          <h3 className="sheet-abilities-title">Saving throws</h3>
          <ul className="save-grid">
            {math.saves.map((save) => (
              <li key={save.id} className="save-row">
                <span>
                  {save.proficient ? <span className="trained-pill">Proficient</span> : null} {save.label}
                </span>
                <span className="skill-mod">{formatModifier(save.modifier)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {combatOpen ? (
      <>
      <h3 className="sheet-abilities-title">Death saves</h3>
      <p className="sheet-note">Roll a d20. 10 or higher is a success. A 20 wakes you with 1 hit point. A 1 is two failures. Three successes stabilize you. Three failures and you die.</p>
      <div className="pip-row">
        <span>Successes</span>
        {[0, 1, 2].map((index) => (
          <button
            key={`s-${index}`}
            type="button"
            className={play.deathSuccesses > index ? "pip is-on" : "pip"}
            aria-label={`Death save success ${index + 1}`}
            aria-pressed={play.deathSuccesses > index}
            onClick={() => onPlay(patchPlay(play, { deathSuccesses: play.deathSuccesses === index + 1 ? index : index + 1 }))}
          />
        ))}
      </div>
      <div className="pip-row">
        <span>Failures</span>
        {[0, 1, 2].map((index) => (
          <button
            key={`f-${index}`}
            type="button"
            className={play.deathFailures > index ? "pip is-on" : "pip"}
            aria-label={`Death save failure ${index + 1}`}
            aria-pressed={play.deathFailures > index}
            onClick={() => {
              const next = play.deathFailures === index + 1 ? index : index + 1;
              onPlay(patchPlay(play, { deathFailures: next, dead: next >= 3 || play.exhaustion >= 6 }));
            }}
          />
        ))}
        <button type="button" className="secondary" onClick={() => onPlay(patchPlay(play, { deathSuccesses: 0, deathFailures: 0, dead: play.exhaustion >= 6 }))}>
          Reset
        </button>
      </div>
      <h3 className="sheet-abilities-title">Conditions</h3>
      <ul className="save-grid">
        {math.conditions.map((condition) => {
          const on = play.conditions.includes(condition.id);
          return (
            <li key={condition.id}>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    onPlay(
                      patchPlay(play, {
                        conditions: on ? play.conditions.filter((id) => id !== condition.id) : [...play.conditions, condition.id],
                      }),
                    )
                  }
                />
                <button
                  type="button"
                  className="condition-read"
                  aria-expanded={openCondition === condition.id}
                  onClick={() => setOpenCondition(openCondition === condition.id ? null : condition.id)}
                >
                  {condition.name}
                </button>
              </label>
              {openCondition === condition.id ? <p className="sheet-note">{condition.text}</p> : null}
            </li>
          );
        })}
      </ul>
      <label>
        Exhaustion
        <select
          aria-label="Exhaustion"
          value={play.exhaustion}
          onChange={(event) => {
            const level = clamp(event.target.value, 0, 6);
            onPlay(patchPlay(play, { exhaustion: level, dead: level >= 6 || play.deathFailures >= 3 }));
          }}
        >
          {[0, 1, 2, 3, 4, 5, 6].map((level) => (
            <option key={level} value={level}>
              {level === 0 ? "None" : level === 6 ? "Level 6, dead" : `Level ${level}`}
            </option>
          ))}
        </select>
      </label>
      <p className="sheet-note">{math.exhaustionNote}</p>
      </>
      ) : null}
      <label className="check-row">
        <input
          type="checkbox"
          checked={play.inspiration}
          onChange={(event) => onPlay(patchPlay(play, { inspiration: event.target.checked }))}
        />
        Heroic Inspiration
      </label>
      <p className="sheet-note">
        {math.inspirationNote}
        {(species ?? "").toLowerCase() === "human" ? " After a long rest, you gain Heroic Inspiration." : ""}
      </p>
    </>
  );
}

export function RestPanel({
  math,
  species,
  current,
  onPlay,
}: {
  math: CombatSheet;
  species: string | null;
  current: number;
  onPlay: (play: PlayState) => void;
}) {
  const play = math.play;
  const [confirmLong, setConfirmLong] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const blocked = math.dead || current < 1;
  const regain = longRestHitDice(math.hitDiceTotal, math.hitDiceLeft);

  function spend(mode: "roll" | "average") {
    if (blocked || math.hitDiceLeft < 1 || math.hitDieSides < 2) return;
    const roll = mode === "roll" ? 1 + Math.floor(Math.random() * math.hitDieSides) : undefined;
    const healed = hitDieHeal({ sides: math.hitDieSides, conMod: math.conMod, mode, roll });
    onPlay(
      patchPlay(play, {
        currentHp: Math.min(math.maxHp, current + healed.heal),
        hitDiceLeft: math.hitDiceLeft - 1,
      }),
    );
    setNote(`Short rest. ${healed.detail}.`);
  }

  function finishShort() {
    if (blocked) return;
    onPlay(patchPlay(play, { featureUses: rechargeCounters(math.counters, play.featureUses, "short") }));
    setNote("Short rest features recharged.");
  }

  function finishLong() {
    if (blocked) return;
    const human = (species ?? "").toLowerCase() === "human";
    onPlay(
      patchPlay(play, {
        currentHp: math.maxHp,
        tempHp: 0,
        hitDiceLeft: regain,
        exhaustion: Math.max(0, play.exhaustion - 1),
        dead: play.deathFailures >= 3,
        featureUses: rechargeCounters(math.counters, play.featureUses, "long"),
        slotsUsed: [],
        concentration: null,
        inspiration: human ? true : play.inspiration,
      }),
    );
    setConfirmLong(false);
    setNote("Long rest finished.");
  }

  return (
    <div className="rest-panel">
      <div className="pip-row">
        <button type="button" className="secondary" disabled={blocked || math.hitDiceLeft < 1} onClick={() => spend("roll")}>
          Short rest, roll a die
        </button>
        <button type="button" className="secondary" disabled={blocked || math.hitDiceLeft < 1} onClick={() => spend("average")}>
          Short rest, take the average
        </button>
        <button type="button" className="secondary" disabled={blocked || math.counters.length === 0} onClick={finishShort}>
          Recharge short rest features
        </button>
        <button type="button" className="secondary" disabled={blocked} onClick={() => setConfirmLong(true)}>
          Long rest
        </button>
      </div>
      {blocked ? <p className="sheet-note">{math.dead ? "You are dead, so you cannot rest." : "You need at least 1 hit point to start a rest."}</p> : null}
      {note ? <p className="sheet-note">{note}</p> : null}
      {confirmLong ? (
        <div className="rest-confirm" role="dialog" aria-label="Confirm long rest">
          <p>
            Take a long rest? Hit points return to {math.maxHp}. Every spent hit die comes back, so you finish with {math.hitDice}. Exhaustion drops by 1. Features recharge.
          </p>
          <div className="pip-row">
            <button type="button" className="primary" onClick={finishLong}>
              Take the long rest
            </button>
            <button type="button" className="secondary" onClick={() => setConfirmLong(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function QuickActions({
  math,
  onPlay,
  onOpen,
  filter = "all",
}: {
  math: CombatSheet;
  onPlay: (play: PlayState) => void;
  onOpen?: (item: { name: string; text: string }) => void;
  filter?: "all" | "action" | "bonus" | "reaction";
}) {
  const groups = math.quickActions.filter((group) => filter === "all" || group.id === filter || (filter === "action" && group.id === "free"));
  if (groups.length === 0) return null;
  const play = math.play;
  return (
    <section className="quick-actions" aria-label="Quick Actions">
      <h3 className="sheet-abilities-title">Quick Actions</h3>
      {groups.map((group) => (
        <div key={group.id} className="quick-group">
          <h4>{group.id === "free" ? "Other" : group.label}</h4>
          <ul className="feature-list">
            {group.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="feature-open"
                  onClick={() => onOpen?.({ name: item.name, text: item.text })}
                >
                  {item.name}
                  {item.badge ? <span className="trained-pill">{item.badge}</span> : null}
                </button>
                {onOpen ? null : <p className="sheet-note">{item.text}</p>}
                {item.id === "rage" ? (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      if (math.raging) {
                        onPlay(patchPlay(play, { featureUses: { ...play.featureUses, raging: 0 } }));
                        return;
                      }
                      const next = spendUse(play.featureUses, math.counters, "rage");
                      if (next) onPlay(patchPlay(play, { featureUses: { ...next, raging: 1 } }));
                    }}
                  >
                    {math.raging ? "End Rage" : "Enter Rage"}
                  </button>
                ) : null}
                {item.id === "flurry" ? (
                  <button
                    type="button"
                    className="secondary"
                    disabled={(math.counters.find((row) => row.id === "focus_points")?.remaining ?? 0) < 1}
                    onClick={() => {
                      const next = spendUse(play.featureUses, math.counters, "focus_points");
                      if (next) onPlay(patchPlay(play, { featureUses: next }));
                    }}
                  >
                    Spend 1 Focus
                  </button>
                ) : null}
                {item.id === "patient_defense" || item.id === "step_of_the_wind" ? (
                  <div className="pip-row">
                    <button type="button" className="secondary">
                      {item.id === "patient_defense" ? "Disengage, no Focus" : "Dash, no Focus"}
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      disabled={(math.counters.find((row) => row.id === "focus_points")?.remaining ?? 0) < 1}
                      onClick={() => {
                        const next = spendUse(play.featureUses, math.counters, "focus_points");
                        if (next) onPlay(patchPlay(play, { featureUses: next }));
                      }}
                    >
                      {item.id === "patient_defense" ? "Disengage and Dodge, spend 1 Focus" : "Disengage and Dash, spend 1 Focus"}
                    </button>
                  </div>
                ) : null}
                {item.id === "deflect_attacks" ? (
                  <button
                    type="button"
                    className="secondary"
                    disabled={(math.counters.find((row) => row.id === "focus_points")?.remaining ?? 0) < 1}
                    onClick={() => {
                      const next = spendUse(play.featureUses, math.counters, "focus_points");
                      if (next) onPlay(patchPlay(play, { featureUses: next }));
                    }}
                  >
                    Redirect, spend 1 Focus
                  </button>
                ) : null}
                {item.id === "whispers" ? (
                  <label>
                    This rest
                    <input
                      aria-label="Whispers of the Dead pick"
                      value={play.whispersPick ?? ""}
                      onChange={(event) => onPlay(patchPlay(play, { whispersPick: event.target.value || null }))}
                    />
                  </label>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export function FeatureCounters({ math, onPlay }: { math: CombatSheet; onPlay: (play: PlayState) => void }) {
  if (math.counters.length === 0 && math.subclassId !== "phantom") return null;
  const play = math.play;
  return (
    <div>
      <h3 className="sheet-abilities-title">Feature uses</h3>
      {math.classId === "barbarian" ? (
        <label className="check-row">
          <input
            type="checkbox"
            checked={math.raging}
            onChange={() => {
              if (math.raging) {
                onPlay(patchPlay(play, { featureUses: { ...play.featureUses, raging: 0 } }));
                return;
              }
              const next = spendUse(play.featureUses, math.counters, "rage");
              if (next) onPlay(patchPlay(play, { featureUses: { ...next, raging: 1 } }));
            }}
          />
          Raging
        </label>
      ) : null}
      <ul className="feature-list">
        {math.counters.map((row) => {
          const label = tableFeatureName(row.id, row.name);
          return (
          <li key={row.id}>
            <p>
              {label}: {row.remaining} of {row.max}
              {row.spends ? " (spends Second Wind)" : ""}
            </p>
            <p className="sheet-note">{row.text}</p>
            {row.max <= 8 ? (
              <div className="pip-row" role="group" aria-label={`${label} uses`}>
                {Array.from({ length: row.max }, (_, index) => {
                  const filled = index < row.remaining;
                  return (
                    <button
                      key={`${row.id}-${index}`}
                      type="button"
                      className={filled ? "pip is-on" : "pip"}
                      aria-label={`${label} use ${index + 1}`}
                      aria-pressed={filled}
                      onClick={() => {
                        if (filled) {
                          const next = spendUse(play.featureUses, math.counters, row.id);
                          if (!next) return;
                          if (row.id === "uncanny_metabolism") {
                            onPlay(patchPlay(play, { featureUses: restorePool(next, math.counters, "focus_points") }));
                            return;
                          }
                          if (row.id === "rage") {
                            onPlay(patchPlay(play, { featureUses: { ...next, raging: 1 } }));
                            return;
                          }
                          onPlay(patchPlay(play, { featureUses: next }));
                          return;
                        }
                        onPlay(patchPlay(play, { featureUses: refundUse(play.featureUses, math.counters, row.id) }));
                      }}
                    />
                  );
                })}
              </div>
            ) : null}
            <div className="pip-row">
              <button
                type="button"
                className="secondary"
                disabled={row.remaining < 1}
                onClick={() => {
                  const next = spendUse(play.featureUses, math.counters, row.id);
                  if (!next) return;
                  if (row.id === "uncanny_metabolism") {
                    onPlay(patchPlay(play, { featureUses: restorePool(next, math.counters, "focus_points") }));
                    return;
                  }
                  if (row.id === "rage") {
                    onPlay(patchPlay(play, { featureUses: { ...next, raging: 1 } }));
                    return;
                  }
                  onPlay(patchPlay(play, { featureUses: next }));
                }}
              >
                Use {label}
              </button>
              {row.id === "focus_points" ? (
                <>
                  <button
                    type="button"
                    className="secondary"
                    disabled={row.remaining < 1}
                    onClick={() => {
                      const next = spendUse(play.featureUses, math.counters, "focus_points");
                      if (next) onPlay(patchPlay(play, { featureUses: next }));
                    }}
                  >
                    Flurry of Blows
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={row.remaining < 1}
                    onClick={() => {
                      const next = spendUse(play.featureUses, math.counters, "focus_points");
                      if (next) onPlay(patchPlay(play, { featureUses: next }));
                    }}
                  >
                    Focused Patient Defense
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={row.remaining < 1}
                    onClick={() => {
                      const next = spendUse(play.featureUses, math.counters, "focus_points");
                      if (next) onPlay(patchPlay(play, { featureUses: next }));
                    }}
                  >
                    Focused Step of the Wind
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={row.remaining < 1}
                    onClick={() => {
                      const next = spendUse(play.featureUses, math.counters, "focus_points");
                      if (next) onPlay(patchPlay(play, { featureUses: next }));
                    }}
                  >
                    Deflect Redirect
                  </button>
                </>
              ) : null}
              {row.id === "lay_on_hands" ? (
                <button
                  type="button"
                  className="secondary"
                  disabled={row.remaining < 5}
                  onClick={() => {
                    const next = spendAmount(play.featureUses, math.counters, "lay_on_hands", 5);
                    if (next) onPlay(patchPlay(play, { featureUses: next }));
                  }}
                >
                  Spend 5, end poisoned
                </button>
              ) : null}
              {row.spends ? (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => onPlay(patchPlay(play, { featureUses: refundUse(play.featureUses, math.counters, row.id) }))}
                >
                  Check still failed
                </button>
              ) : null}
            </div>
          </li>
          );
        })}
      </ul>
    </div>
  );
}

export function AttackList({
  math,
  onOpen,
  onRoll,
}: {
  math: CombatSheet;
  onOpen?: (key: string) => void;
  onRoll: (expression: string) => void;
}) {
  return (
    <ul className="weapon-list">
      {math.attacks.map((attack) => (
        <li key={attack.key}>
          <button
            className="weapon-row"
            type="button"
            onClick={() => (onOpen ? onOpen(attack.key) : onRoll(attack.attackRoll))}
          >
            <span className="attack-name">{attack.name}</span>
            <span className="attack-range">{attack.range}</span>
            <span className="attack-hit">{formatModifier(attack.toHit)}</span>
            <span className="attack-damage">
              {attack.damage} {attack.type}
            </span>
          </button>
          {onOpen ? null : (
            <>
              {attack.properties ? <p className="sheet-note">{attack.properties}</p> : null}
              {attack.mastery ? (
                <p className="sheet-note" title={attack.masteryText ?? undefined}>
                  {attack.mastery}. {attack.masteryText}
                </p>
              ) : null}
              {attack.note ? <p className="sheet-note">{attack.note}</p> : null}
              {attack.damageRoll ? (
                <button type="button" className="secondary" onClick={() => onRoll(attack.damageRoll ?? "1d4")}>
                  Roll damage
                </button>
              ) : null}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export function GearCombat({
  math,
  onPlay,
  onRoll,
  readOnly = false,
  showAttacks = true,
  showPurse = true,
}: {
  math: CombatSheet;
  onPlay: (play: PlayState) => void;
  onRoll: (expression: string) => void;
  readOnly?: boolean;
  showAttacks?: boolean;
  showPurse?: boolean;
}) {
  const play = math.play;
  const weapons = selectedWeapons(math);
  const mastery = selectedMastery(math);
  const gamingLabel = TOOL_LABELS[play.gamingSet ?? math.toolId ?? ""] ?? "Gaming set";
  return (
    <>
      {math.classKnown && math.armorId === "none" && math.attacks.length === 1 && math.attacks[0]?.weaponId === "unarmed" && !play.fighterKit ? (
        <p className="sheet-note">No armor or weapons chosen yet. AC is unarmored, and the only attack is an unarmed strike.</p>
      ) : null}
      {math.fightingStyles && math.counters.some((row) => row.id === "second_wind") ? (
        <KitPicker
          title="Fighter starting equipment"
          rows={FIGHTER_KITS}
          value={play.fighterKit}
          onPick={(id) => pickFighterKit(play, id, onPlay)}
        />
      ) : null}
      {math.backgroundId === "soldier" ? (
        <KitPicker
          title="Soldier equipment"
          rows={soldierKits(gamingLabel)}
          value={play.soldierKit}
          onPick={(id) => pickSoldierKit(play, id, onPlay, gamingLabel)}
        />
      ) : null}
      {showAttacks ? <AttackList math={math} onRoll={onRoll} /> : null}
      {math.weaponChoices.length > 1 ? (
        <>
          <h3>Weapons</h3>
          <ul className="save-grid">
            {math.weaponChoices.map((weapon) => {
              const on = weapons.includes(weapon.id);
              return (
                <li key={weapon.id}>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => {
                        const next = on ? weapons.filter((id) => id !== weapon.id) : [...weapons, weapon.id];
                        onPlay(patchPlay(play, { weaponIds: next.length > 0 ? next : ["unarmed"] }));
                      }}
                    />
                    {weapon.name}
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {math.masteryLimit > 0 ? (
        <>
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
                const on = mastery.includes(weapon.id);
                return (
                  <li key={`m-${weapon.id}`}>
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => {
                          if (on) {
                            onPlay(patchPlay(play, { masteryIds: mastery.filter((id) => id !== weapon.id) }));
                            return;
                          }
                          const next = [...mastery, weapon.id].slice(-math.masteryLimit);
                          onPlay(patchPlay(play, { masteryIds: next }));
                        }}
                      />
                      {weapon.name}
                    </label>
                  </li>
                );
              })}
          </ul>
        </>
      ) : null}
      <label>
        Armor
        <select
          aria-label="Armor"
          value={play.armorId ?? math.armorId}
          onChange={(event) => onPlay(patchPlay(play, { armorId: event.target.value }))}
        >
          {math.armorChoices.map((armor) => (
            <option key={armor.id} value={armor.id}>
              {armor.name}
              {ARMORS.find((row) => row.id === armor.id) ? ` (${ARMORS.find((row) => row.id === armor.id)?.base})` : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="check-row">
        <input
          type="checkbox"
          checked={play.shield == null ? math.shieldOn : play.shield}
          onChange={(event) => onPlay(patchPlay(play, { shield: event.target.checked }))}
        />
        Shield (+2 AC)
      </label>
      {math.fightingStyles ? (
        <label>
          Fighting style
          <select
            aria-label="Fighting style"
            value={FIGHTING_STYLES.some((style) => style === play.fightingStyle) ? (play.fightingStyle ?? "") : ""}
            onChange={(event) => onPlay(patchPlay(play, { fightingStyle: event.target.value || null }))}
          >
            <option value="">Choose one</option>
            {FIGHTING_STYLES.map((style) => (
              <option key={style} value={style}>
                {style}
              </option>
            ))}
          </select>
          {math.styleOpen ? <span className="sheet-alert">Choose a fighting style. None is chosen yet.</span> : null}
        </label>
      ) : null}
      {math.primalChoice ? (
        <label>
          Primal Order
          <select
            aria-label="Primal Order"
            value={play.primalOrder ?? ""}
            onChange={(event) =>
              onPlay(patchPlay(play, { primalOrder: event.target.value === "warden" || event.target.value === "magician" ? event.target.value : null }))
            }
          >
            <option value="">Choose one</option>
            <option value="magician">Magician</option>
            <option value="warden">Warden</option>
          </select>
        </label>
      ) : null}
      {math.gamingChoice ? (
        <label>
          Gaming set
          <select
            aria-label="Gaming set"
            value={play.gamingSet ?? ((GAMING_SETS as readonly string[]).includes(math.toolId ?? "") ? math.toolId ?? "" : "")}
            onChange={(event) => onPlay(patchPlay(play, { gamingSet: event.target.value || null }))}
          >
            <option value="">Choose a gaming set</option>
            {GAMING_SETS.map((id) => (
              <option key={id} value={id}>
                {TOOL_LABELS[id] ?? id}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {showPurse ? (
        <>
      <h3>Equipment</h3>
      <p className="sheet-note">{math.carryDetail}</p>
      {play.gear.length > 0 ? (
        <ul className="gear-use-list">
          {play.gear.map((item) => (
            <li key={item} className="gear-use-row">
              <span>{item}</span>
              {readOnly ? null : (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => onPlay(patchPlay(play, { gear: play.gear.filter((line) => line !== item) }))}
                >
                  Mark used
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <label>
        Personal gear notes
        <textarea
          aria-label="Personal gear notes"
          readOnly={readOnly}
          value={play.gear.join("\n")}
          onChange={(event) =>
            onPlay(
              patchPlay(play, {
                gear: event.target.value
                  .split("\n")
                  .map((line) => line.trim())
                  .filter(Boolean)
                  .slice(0, 40),
              }),
            )
          }
        />
      </label>
        </>
      ) : null}
      <h3>Attunement</h3>
      <p className="sheet-note">Attune up to three items. A short rest is not enough to swap one.</p>
      <ul className="save-grid">
        {[0, 1, 2].map((index) => (
          <li key={`attune-${index}`}>
            <label>
              Item {index + 1}
              <input
                aria-label={`Attuned item ${index + 1}`}
                readOnly={readOnly}
                value={play.attuned[index] ?? ""}
                onChange={(event) => {
                  const next = [play.attuned[0] ?? "", play.attuned[1] ?? "", play.attuned[2] ?? ""];
                  next[index] = event.target.value;
                  onPlay(patchPlay(play, { attuned: next }));
                }}
              />
            </label>
          </li>
        ))}
      </ul>
      {showPurse ? (
      <div className="sheet-split">
        {(
          [
            ["gp", "Gold"],
            ["sp", "Silver"],
            ["cp", "Copper"],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              inputMode="numeric"
              aria-label={label}
              value={play[key]}
              onChange={(event) => onPlay(patchPlay(play, { [key]: clamp(event.target.value, 0, 99999) }))}
            />
          </label>
        ))}
      </div>
      ) : null}
    </>
  );
}

export function StoryCombat({
  math,
  species,
  speciesOption,
  onPlay,
  showFeatures = true,
  showTraining = true,
  showSpells = true,
  onOpenSpell,
}: {
  math: CombatSheet;
  species: string | null;
  speciesOption: string | null;
  onPlay: (play: PlayState) => void;
  showFeatures?: boolean;
  showTraining?: boolean;
  showSpells?: boolean;
  onOpenSpell?: (spell: { name: string; text: string; level?: number }) => void;
}) {
  const traits = speciesTraitsAt(species, Math.max(1, math.shownLevel), speciesOption);
  const play = math.play;
  const [spellBook, setSpellBook] = useState<"ready" | "all">("ready");
  const cantripLimit = (math.spells?.cantrips ?? 0) + (play.primalOrder === "magician" ? 1 : 0);
  return (
    <>
      {showFeatures && math.features.length > 0 ? (
        <article className="paper">
          <h3>Class features</h3>
          <ul className="feature-list">
            {math.features.map((feature) => (
              <li key={`${feature.source}-${feature.level}-${feature.name}`}>
                <details className="feature-card">
                  <summary className="tap-target">
                    {feature.name}
                    {math.subclassHomebrew && feature.source === math.subclassName ? <span className="trained-pill">Homebrew</span> : null}
                  </summary>
                  <p className="sheet-note">
                    {feature.source} · level {feature.level}
                    {math.subclassHomebrew && feature.source === math.subclassName ? " · Homebrew, not SRD 5.2" : ""}
                  </p>
                  <p>{feature.text}</p>
                </details>
              </li>
            ))}
          </ul>
          {math.shownLevel >= 3 && !math.subclassName ? <p className="sheet-note">Your DM records a subclass here.</p> : null}
        </article>
      ) : null}
      {showFeatures && traits.length > 0 ? (
        <article className="paper">
          <h3>Species traits</h3>
          <ul className="feature-list">
            {traits.map((trait) => (
              <li key={trait.id}>
                <details className="feature-card">
                  <summary className="tap-target">{trait.name}</summary>
                  <p>{trait.text}</p>
                </details>
              </li>
            ))}
          </ul>
        </article>
      ) : null}
      {showTraining ? (
      <article className="paper">
        <h3>Training</h3>
        <p>Size. {math.sizeDetail}</p>
        <p>Languages. {math.languages.join(", ")}. Common, plus two more.</p>
        <div className="sheet-split">
          {[0, 1].map((index) => (
            <label key={index}>
              Language {index + 1}
              <select
                aria-label={`Language ${index + 1}`}
                value={play.originLanguages[index] ?? ""}
                onChange={(event) => {
                  const next = [...play.originLanguages];
                  next[index] = event.target.value;
                  onPlay(patchPlay(play, { originLanguages: next.filter(Boolean).slice(0, 2) }));
                }}
              >
                <option value="">Choose</option>
                {STANDARD_LANGUAGES.map((language) => (
                  <option key={language.id} value={language.id}>
                    {language.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p>Armor. {math.armorTraining}</p>
        <p>Weapons. {math.weaponTraining}</p>
        {math.tools.length > 0 ? <p>Tools. {math.tools.join(", ")}</p> : null}
      </article>
      ) : null}
      {showTraining && math.counters.some((row) => row.id === "second_wind") ? (
        <article className="paper">
          <h3>Fighter skills</h3>
          <p className="sheet-note">Choose 2: Acrobatics, Animal Handling, Athletics, History, Insight, Intimidation, Persuasion, Perception, or Survival.</p>
          <ul className="save-grid">
            {FIGHTER_SKILL_IDS.map((id) => {
              const on = play.classSkills.includes(id);
              return (
                <li key={id}>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => onPlay(patchPlay(play, { classSkills: takeTwo(play.classSkills, id, FIGHTER_SKILL_IDS) }))}
                    />
                    {skillLabel(id)}
                  </label>
                </li>
              );
            })}
          </ul>
        </article>
      ) : null}
      {showTraining && math.expertiseLimit > 0 ? (
        <article className="paper">
          <h3>Expertise</h3>
          <p className="sheet-note">Choose {math.expertiseLimit}. Your proficiency bonus is doubled for each.</p>
          <ul className="save-grid">
            {(math.skillIds.length > 0 ? math.skillIds : []).map((id) => {
              const on = play.expertiseIds.includes(id);
              return (
                <li key={id}>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => {
                        const next = on ? play.expertiseIds.filter((skill) => skill !== id) : [...play.expertiseIds, id].slice(-math.expertiseLimit);
                        onPlay(patchPlay(play, { expertiseIds: next }));
                      }}
                    />
                    {skillLabel(id)}
                  </label>
                </li>
              );
            })}
          </ul>
        </article>
      ) : null}
      {showFeatures && math.feats.length > 0 ? (
        <article className="paper">
          <h3>Feats</h3>
          <ul className="feature-list">
            {math.feats.map((feat) => (
              <li key={feat.name}>
                <details className="feature-card">
                  <summary className="tap-target">{feat.name}</summary>
                  <p>{feat.text}</p>
                </details>
              </li>
            ))}
          </ul>
        </article>
      ) : null}
      {showFeatures && math.abilityNotes.length > 0 ? (
        <article className="paper">
          <h3>Ability increases</h3>
          {math.abilityNotes.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </article>
      ) : null}
      {showSpells && math.spells ? (
        <article className="paper">
          <h3 className="sheet-abilities-title">Spellcasting</h3>
          <p className="spell-head">
            {math.spells.abilityLabel} · Attack {formatModifier(math.spells.attack)} · DC {math.spells.saveDc}
          </p>
          {play.concentration ? (
            <p className="sheet-note">
              Concentrating on {play.concentration}.{" "}
              <button type="button" className="secondary" onClick={() => onPlay(patchPlay(play, { concentration: null }))}>
                End concentration
              </button>
            </p>
          ) : null}
          <ul className="feature-list spell-slots">
            {math.spells.slots.map((slot) => (
              <li key={slot.level}>
                <p className="spell-slot-label">
                  Lv {slot.level}
                </p>
                <span className="pip-row slot-pips" role="group" aria-label={`Level ${slot.level} spell slots`}>
                  {Array.from({ length: slot.total }, (_, index) => {
                    const left = Math.max(0, slot.total - (play.slotsUsed[slot.level - 1] ?? 0));
                    const filled = index < left;
                    return (
                      <button
                        key={`slot-${slot.level}-${index}`}
                        type="button"
                        className={filled ? "pip is-on" : "pip"}
                        aria-label={`Level ${slot.level} slot ${index + 1}`}
                        aria-pressed={filled}
                        onClick={() => {
                          const used = [...play.slotsUsed];
                          while (used.length < slot.level) used.push(0);
                          used[slot.level - 1] = filled ? Math.min(slot.total, (used[slot.level - 1] ?? 0) + 1) : Math.max(0, (used[slot.level - 1] ?? 0) - 1);
                          onPlay(patchPlay(play, { slotsUsed: used }));
                        }}
                      />
                    );
                  })}
                </span>
              </li>
            ))}
          </ul>
          <div className="action-filters spell-book-filters" role="group" aria-label="Spell list">
            <button type="button" className={spellBook === "ready" ? "is-on" : undefined} aria-pressed={spellBook === "ready"} onClick={() => setSpellBook("ready")}>
              Ready
            </button>
            <button type="button" className={spellBook === "all" ? "is-on" : undefined} aria-pressed={spellBook === "all"} onClick={() => setSpellBook("all")}>
              All spells
            </button>
          </div>
          {spellBook === "ready" && play.knownCantrips.length === 0 ? (
            <p className="sheet-note">Choose cantrips in All spells.</p>
          ) : null}
          {(spellBook === "ready" ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 0] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
            .map((level) => ({
              level,
              rows: math.spells!.spells
                .filter((spell) => spell.level === level)
                .filter((spell) => {
                  if (spellBook === "all") return true;
                  if (spell.level === 0) return play.knownCantrips.includes(spell.name);
                  return spell.always || play.preparedSpells.includes(spell.name);
                })
                .slice()
                .sort((left, right) => left.name.localeCompare(right.name)),
            }))
            .filter((group) => group.rows.length > 0)
            .map((group) => (
              <section key={`spell-level-${group.level}`} className="spell-level">
                <h4>{group.level === 0 ? "Cantrips" : `Level ${group.level}`}</h4>
                <ul className="feature-list spell-rows">
                  {group.rows.map((spell) => (
                    <li key={spell.name}>
                      <label className="check-row">
                        {spell.always ? <span className="trained-pill">Ready</span> : spell.level === 0 ? (
                          spellBook === "all" ? (
                            <input
                              type="checkbox"
                              checked={play.knownCantrips.includes(spell.name)}
                              aria-label={`Know ${spell.name}`}
                              onChange={() => {
                                const on = play.knownCantrips.includes(spell.name);
                                const next = on
                                  ? play.knownCantrips.filter((name) => name !== spell.name)
                                  : [...play.knownCantrips, spell.name].slice(-Math.max(cantripLimit, 1));
                                onPlay(patchPlay(play, { knownCantrips: next }));
                              }}
                            />
                          ) : (
                            <span className="trained-pill">Ready</span>
                          )
                        ) : (
                          <input
                            type="checkbox"
                            checked={play.preparedSpells.includes(spell.name)}
                            aria-label={`Prepare ${spell.name}`}
                            onChange={() => {
                              const on = play.preparedSpells.includes(spell.name);
                              onPlay(
                                patchPlay(play, {
                                  preparedSpells: on
                                    ? play.preparedSpells.filter((name) => name !== spell.name)
                                    : [...play.preparedSpells, spell.name],
                                }),
                              );
                            }}
                          />
                        )}
                        <button
                          type="button"
                          className="feature-open"
                          onClick={() => onOpenSpell?.({ name: spell.name, text: spell.text, level: spell.level })}
                        >
                          {spell.name}
                          {spell.always ? " · always" : ""}
                        </button>
                        {spell.level > 0 ? (
                          <button
                            type="button"
                            className="secondary spell-cast"
                            onClick={() => {
                              const slots = math.spells?.slots ?? [];
                              const open = slots.find((slot) => slot.level >= spell.level && slot.total - (play.slotsUsed[slot.level - 1] ?? 0) > 0);
                              if (!open) return;
                              const used = [...play.slotsUsed];
                              while (used.length < open.level) used.push(0);
                              used[open.level - 1] = (used[open.level - 1] ?? 0) + 1;
                              const concentrating = /concentration/i.test(spell.text);
                              onPlay(patchPlay(play, { slotsUsed: used, concentration: concentrating ? spell.name : play.concentration }));
                            }}
                          >
                            Cast
                          </button>
                        ) : null}
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </article>
      ) : null}
      {showSpells && math.otherSpells.length > 0 ? (
        <article className="paper">
          <h3>Spells</h3>
          <ul className="feature-list">
            {math.otherSpells.map((spell) => (
              <li key={spell.name}>
                <h3>{spell.name}</h3>
                <p>{spell.text}</p>
              </li>
            ))}
          </ul>
        </article>
      ) : null}
    </>
  );
}

export function clamp(value: string, min: number, max: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, Math.floor(number)));
}

function KitPicker({
  title,
  rows,
  value,
  onPick,
}: {
  title: string;
  rows: { id: string; label: string; detail: string }[];
  value: string | null;
  onPick: (id: string) => void;
}) {
  return (
    <fieldset className="kit-picker">
      <legend>{title}</legend>
      {rows.map((row) => (
        <label key={row.id} className="check-row">
          <input type="radio" name={title} checked={value === row.id} onChange={() => onPick(row.id)} />
          <span>
            {row.label}. {row.detail}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function pickFighterKit(play: PlayState, id: string, onPlay: (play: PlayState) => void) {
  if (kitPickNeedsConfirm(play, "fighter", id) && !window.confirm("Replace the current starting kit? Personal notes stay.")) return;
  const next = applyFighterKit(play, id);
  if (next) onPlay(next);
}

function pickSoldierKit(play: PlayState, id: string, onPlay: (play: PlayState) => void, gamingLabel: string) {
  if (kitPickNeedsConfirm(play, "soldier", id) && !window.confirm("Replace the current starting kit? Personal notes stay.")) return;
  const next = applySoldierKit(play, id, gamingLabel);
  if (next) onPlay(next);
}
