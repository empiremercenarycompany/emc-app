"use client";

import { useState } from "react";
import { applyDamage, applyHeal, grantTempHp } from "@/lib/rules/sheet-hp";
import { rollDice } from "@/lib/rules/dice";
import type { PlayState } from "@/lib/rules/play-state";
import type { CombatSheet } from "@/lib/rules/sheet-math";
import { clamp, patchPlay } from "@/components/sheet-combat";
import { CONDITIONS } from "@/lib/rules/feat-rules";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"] as const;

export function HpPanel({
  math,
  onPlay,
}: {
  math: CombatSheet;
  onPlay: (play: PlayState) => void;
}) {
  const play = math.play;
  const current = play.currentHp ?? math.currentHp;
  const [amount, setAmount] = useState("1");
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  const down = current < 1;

  function push(digit: string) {
    setAmount((value) => `${value === "0" ? "" : value}${digit}`.slice(0, 3) || "0");
  }

  function deathSave() {
    const roll = rollDice("1d20");
    const natural = roll.kept[0] ?? roll.total;
    if (natural === 20) {
      onPlay(patchPlay(play, { currentHp: 1, deathSuccesses: 0, deathFailures: 0, dead: false }));
      return;
    }
    if (natural === 1) {
      const failures = Math.min(3, play.deathFailures + 2);
      onPlay(patchPlay(play, { deathFailures: failures, dead: failures >= 3 || play.exhaustion >= 6 }));
      return;
    }
    if (natural >= 10) {
      onPlay(patchPlay(play, { deathSuccesses: Math.min(3, play.deathSuccesses + 1) }));
      return;
    }
    const failures = Math.min(3, play.deathFailures + 1);
    onPlay(patchPlay(play, { deathFailures: failures, dead: failures >= 3 || play.exhaustion >= 6 }));
  }

  return (
    <div className="hp-panel">
      <p className="sheet-plain">
        {current} / {math.maxHp} HP
        {play.tempHp > 0 ? ` · ${play.tempHp} temp` : ""}
      </p>
      <p className="hp-amount" aria-live="polite">
        {amount}
      </p>
      <div className="hp-keypad">
        {KEYS.map((digit) => (
          <button key={digit} type="button" onClick={() => push(digit)}>
            {digit}
          </button>
        ))}
        <button type="button" onClick={() => setAmount("0")}>
          Clear
        </button>
      </div>
      <div className="pip-row">
        <button
          type="button"
          className="primary"
          onClick={() => onPlay(patchPlay(play, applyDamage(current, play.tempHp, n)))}
        >
          Damage
        </button>
        <button type="button" className="secondary" onClick={() => onPlay(patchPlay(play, { currentHp: applyHeal(current, math.maxHp, n) }))}>
          Heal
        </button>
        <button type="button" className="secondary" onClick={() => onPlay(patchPlay(play, { tempHp: grantTempHp(play.tempHp, n) }))}>
          Temp HP
        </button>
      </div>
      {down ? (
        <div>
          <h3 className="sheet-abilities-title">Death saves</h3>
          <p className="sheet-note">
            Successes {play.deathSuccesses} · Failures {play.deathFailures}
          </p>
          <button type="button" className="primary" onClick={deathSave}>
            Roll death save
          </button>
        </div>
      ) : null}
      <fieldset className="condition-picks">
        <legend>Conditions</legend>
        {CONDITIONS.map((condition) => {
          const on = play.conditions.includes(condition.id);
          return (
            <label key={condition.id} className="check-row">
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
          );
        })}
      </fieldset>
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
              {level === 0 ? "None" : level === 6 ? "Level 6" : `Level ${level}`}
            </option>
          ))}
        </select>
      </label>
      <div className="sheet-split">
        <label>
          Current HP
          <input
            inputMode="numeric"
            aria-label="Current HP"
            value={current}
            onChange={(event) => onPlay(patchPlay(play, { currentHp: clamp(event.target.value, 0, math.maxHp) }))}
          />
        </label>
        <label>
          Temporary HP
          <input
            inputMode="numeric"
            aria-label="Temporary HP"
            value={play.tempHp}
            onChange={(event) => onPlay(patchPlay(play, { tempHp: clamp(event.target.value, 0, 999) }))}
          />
        </label>
      </div>
      <p className="sheet-note">
        {math.classKnown
          ? `${math.hitDiceLeft} of ${math.hitDice} left. Spend them on a short rest. A long rest restores every spent hit die.`
          : "Townsperson HP, before induction. No hit dice yet."}
      </p>
    </div>
  );
}
