"use client";

import { GAMING_SETS, TOOL_LABELS } from "@/lib/rules/backgrounds";
import { FIGHTING_STYLES } from "@/lib/rules/feat-rules";
import { formatModifier } from "@/lib/rules/modifiers";
import type { PlayState } from "@/lib/rules/play-state";
import type { CombatSheet } from "@/lib/rules/sheet-math";
import { skillLabel } from "@/lib/rules/skill-names";
import { speciesTraitsAt } from "@/lib/rules/species-traits";
import { ARMORS } from "@/lib/rules/armor";

export function patchPlay(play: PlayState, partial: Partial<PlayState>): PlayState {
  return { ...play, ...partial };
}

function selectedWeapons(math: CombatSheet): string[] {
  if (math.play.weaponIds.length > 0) return math.play.weaponIds;
  return math.attacks.map((attack) => attack.weaponId).filter((id): id is string => Boolean(id));
}

function selectedMastery(math: CombatSheet): string[] {
  if (math.play.masteryIds.length > 0) return math.play.masteryIds;
  return math.attacks.filter((attack) => attack.mastery && attack.weaponId).map((attack) => attack.weaponId as string);
}

export function OverviewCombat({
  math,
  species,
  onPlay,
}: {
  math: CombatSheet;
  species: string | null;
  onPlay: (play: PlayState) => void;
}) {
  const play = math.play;
  return (
    <>
      <div className="sheet-split">
        <label>
          Current HP
          <input
            inputMode="numeric"
            aria-label="Current hit points"
            value={play.currentHp ?? math.currentHp}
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
          <span className="pip-row">
            <button type="button" className="secondary" onClick={() => onPlay(patchPlay(play, { hitDiceLeft: Math.max(0, math.hitDiceLeft - 1) }))} disabled={math.hitDiceTotal < 1}>
              Spend
            </button>
            <button type="button" className="secondary" onClick={() => onPlay(patchPlay(play, { hitDiceLeft: math.hitDiceTotal }))} disabled={math.hitDiceTotal < 1}>
              Refill
            </button>
          </span>
        </label>
      </div>
      <p className="sheet-note">
        {math.classKnown
          ? `${math.hitDiceLeft} of ${math.hitDice} left. A short rest can spend them. A long rest refills them.`
          : "Townsperson hit points, before induction. No hit dice yet."}
      </p>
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
            onClick={() => onPlay(patchPlay(play, { deathFailures: play.deathFailures === index + 1 ? index : index + 1 }))}
          />
        ))}
        <button type="button" className="secondary" onClick={() => onPlay(patchPlay(play, { deathSuccesses: 0, deathFailures: 0 }))}>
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
                {condition.name}
              </label>
              {on ? <p className="sheet-note">{condition.text}</p> : null}
            </li>
          );
        })}
      </ul>
      <label>
        Exhaustion
        <select
          aria-label="Exhaustion"
          value={play.exhaustion}
          onChange={(event) => onPlay(patchPlay(play, { exhaustion: clamp(event.target.value, 0, 6) }))}
        >
          {[0, 1, 2, 3, 4, 5, 6].map((level) => (
            <option key={level} value={level}>
              {level === 0 ? "None" : `Level ${level}`}
            </option>
          ))}
        </select>
      </label>
      <p className="sheet-note">{math.exhaustionNote}</p>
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

export function GearCombat({
  math,
  onPlay,
  onRoll,
}: {
  math: CombatSheet;
  onPlay: (play: PlayState) => void;
  onRoll: (expression: string) => void;
}) {
  const play = math.play;
  const weapons = selectedWeapons(math);
  const mastery = selectedMastery(math);
  return (
    <>
      <ul className="weapon-list">
        {math.attacks.map((attack) => (
          <li key={attack.key}>
            <button className="weapon-row" type="button" onClick={() => onRoll(attack.attackRoll)}>
              <span>{attack.name}</span>
              <span>{formatModifier(attack.toHit)}</span>
              <span>
                {attack.damage} {attack.type}
              </span>
            </button>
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
          </li>
        ))}
      </ul>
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
          <p className="sheet-note">Choose {math.masteryLimit}. You can swap one after a long rest.</p>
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
            value={play.fightingStyle ?? ""}
            onChange={(event) => onPlay(patchPlay(play, { fightingStyle: event.target.value || null }))}
          >
            <option value="">Choose one</option>
            {FIGHTING_STYLES.map((style) => (
              <option key={style} value={style}>
                {style}
              </option>
            ))}
          </select>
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
      <h3>Equipment</h3>
      <label>
        Gear, one item a line
        <textarea
          aria-label="Equipment"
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
    </>
  );
}

export function StoryCombat({
  math,
  species,
  speciesOption,
  onPlay,
}: {
  math: CombatSheet;
  species: string | null;
  speciesOption: string | null;
  onPlay: (play: PlayState) => void;
}) {
  const traits = speciesTraitsAt(species, Math.max(1, math.shownLevel), speciesOption);
  const play = math.play;
  return (
    <>
      {math.features.length > 0 ? (
        <article className="paper">
          <h3>Class features</h3>
          <ul className="feature-list">
            {math.features.map((feature) => (
              <li key={`${feature.source}-${feature.level}-${feature.name}`}>
                <h3>{feature.name}</h3>
                <p className="sheet-note">
                  {feature.source} · level {feature.level}
                </p>
                <p>{feature.text}</p>
              </li>
            ))}
          </ul>
          {math.shownLevel >= 3 && !math.subclassName ? <p className="sheet-note">Your DM records a subclass here.</p> : null}
        </article>
      ) : null}
      {traits.length > 0 ? (
        <article className="paper">
          <h3>Species traits</h3>
          <ul className="feature-list">
            {traits.map((trait) => (
              <li key={trait.id}>
                <h3>{trait.name}</h3>
                <p>{trait.text}</p>
              </li>
            ))}
          </ul>
        </article>
      ) : null}
      <article className="paper">
        <h3>Training</h3>
        <p>Size. {math.sizeDetail}</p>
        <p>Languages. {math.languages.join(", ")}</p>
        <p>Armor. {math.armorTraining}</p>
        <p>Weapons. {math.weaponTraining}</p>
        {math.tools.length > 0 ? <p>Tools. {math.tools.join(", ")}</p> : null}
      </article>
      {math.expertiseLimit > 0 ? (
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
      {math.feats.length > 0 ? (
        <article className="paper">
          <h3>Feats</h3>
          <ul className="feature-list">
            {math.feats.map((feat) => (
              <li key={feat.name}>
                <h3>{feat.name}</h3>
                <p>{feat.text}</p>
              </li>
            ))}
          </ul>
        </article>
      ) : null}
      {math.abilityNotes.length > 0 ? (
        <article className="paper">
          <h3>Ability increases</h3>
          {math.abilityNotes.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </article>
      ) : null}
      {math.spells ? (
        <article className="paper">
          <h3>Spellcasting</h3>
          <p>
            {math.spells.abilityLabel}. Save DC {math.spells.saveDc}. Spell attack {formatModifier(math.spells.attack)}.
          </p>
          <p className="sheet-note">
            {math.spells.cantrips > 0 ? `${math.spells.cantrips} cantrips. ` : ""}
            Prepare {math.spells.prepared}. Cantrips and spells marked always do not count against that number.
          </p>
          <ul className="feature-list">
            {math.spells.slots.map((slot) => (
              <li key={slot.level}>
                <p>
                  Level {slot.level}: {Math.max(0, slot.total - (play.slotsUsed[slot.level - 1] ?? 0))} of {slot.total} slots left
                </p>
                <span className="pip-row">
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      const used = [...play.slotsUsed];
                      while (used.length < slot.level) used.push(0);
                      used[slot.level - 1] = Math.min(slot.total, (used[slot.level - 1] ?? 0) + 1);
                      onPlay(patchPlay(play, { slotsUsed: used }));
                    }}
                  >
                    Spend
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      const used = [...play.slotsUsed];
                      while (used.length < slot.level) used.push(0);
                      used[slot.level - 1] = 0;
                      onPlay(patchPlay(play, { slotsUsed: used }));
                    }}
                  >
                    Refill
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <ul className="feature-list">
            {math.spells.spells.map((spell) => {
              return (
                <li key={spell.name}>
                  <label className="check-row">
                    {spell.level === 0 || spell.always ? <span className="trained-pill">Ready</span> : (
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
                    {spell.name}
                    {spell.level === 0 ? " (cantrip)" : ` (level ${spell.level})`}
                    {spell.always ? " (always prepared)" : ""}
                  </label>
                  <p>{spell.text}</p>
                </li>
              );
            })}
          </ul>
        </article>
      ) : null}
      {math.otherSpells.length > 0 ? (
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

function clamp(value: string, min: number, max: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, Math.floor(number)));
}
