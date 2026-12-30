"use client";

import { useState } from "react";
import { applyDamage, applyHeal, grantTempHp } from "@/lib/rules/sheet-hp";
import type { PlayState } from "@/lib/rules/play-state";
import type { CombatSheet } from "@/lib/rules/sheet-math";
import { clamp, patchPlay } from "@/components/sheet-combat";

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

  return (
    <div className="hp-panel">
      <p className="sheet-plain">
        {current} of {math.maxHp}
        {play.tempHp > 0 ? ` · ${play.tempHp} temporary` : ""}
      </p>
      <label>
        Amount
        <input
          inputMode="numeric"
          aria-label="HP amount"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </label>
      <div className="pip-row">
        <button
          type="button"
          className="primary"
          onClick={() => {
            const next = applyDamage(current, play.tempHp, n);
            onPlay(patchPlay(play, next));
          }}
        >
          Damage
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => onPlay(patchPlay(play, { currentHp: applyHeal(current, math.maxHp, n) }))}
        >
          Heal
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => onPlay(patchPlay(play, { tempHp: grantTempHp(play.tempHp, n) }))}
        >
          Temp HP
        </button>
      </div>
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
          : "Townsperson HP, before induction. No hit dice yet."}
      </p>
    </div>
  );
}
