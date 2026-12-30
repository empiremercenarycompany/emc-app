"use client";

import { useState } from "react";
import { rollDice, type DiceRoll } from "@/lib/rules/dice";

export type RollRequest = {
  label: string;
  expression: string;
  breakdown: string;
  critMin?: number;
};

function signed(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

export function RollPanel({
  request,
  log,
  onLog,
}: {
  request: RollRequest;
  log: { label: string; total: number; detail: string }[];
  onLog: (entry: { label: string; total: number; detail: string }) => void;
}) {
  const [mode, setMode] = useState<"normal" | "advantage" | "disadvantage">("normal");
  const [result, setResult] = useState<DiceRoll | null>(null);
  const d20 = /^1d20/i.test(request.expression.trim());

  function roll() {
    const next = rollDice(request.expression, {
      advantage: d20 && mode === "advantage",
      disadvantage: d20 && mode === "disadvantage",
    });
    setResult(next);
    const natural = next.kept[0] ?? 0;
    const crit = request.critMin && natural >= request.critMin ? " Critical." : "";
    const dice = next.kept.join(" + ");
    onLog({
      label: request.label,
      total: next.total,
      detail: `${dice} ${signed(next.modifier)} · ${mode}${crit}`,
    });
  }

  const natural = result?.kept[0] ?? 0;
  const critical = Boolean(result && request.critMin && natural >= request.critMin);

  return (
    <div className="roll-panel">
      <p className="sheet-plain">{request.breakdown}</p>
      <p className="sheet-note">{request.expression}</p>
      {d20 ? (
        <div className="action-filters" role="group" aria-label="Roll mode">
          {(["normal", "advantage", "disadvantage"] as const).map((item) => (
            <button key={item} type="button" className={mode === item ? "is-on" : undefined} aria-pressed={mode === item} onClick={() => setMode(item)}>
              {item === "normal" ? "Normal" : item === "advantage" ? "Advantage" : "Disadvantage"}
            </button>
          ))}
        </div>
      ) : null}
      <button type="button" className="primary" onClick={roll}>
        Roll {request.expression}
      </button>
      {result ? (
        <div role="status">
          <p className="roll-total">
            {result.total}
            {critical ? " · critical" : ""}
          </p>
          <p className="sheet-note">
            Kept {result.kept.join(", ")} {signed(result.modifier)} = {result.total}
            {result.otherRolls ? ` · other roll ${result.otherRolls.join(", ")}` : ""}
          </p>
          {critical ? <p className="sheet-note">Critical hit. Roll the damage dice twice.</p> : null}
        </div>
      ) : null}
      {log.length > 0 ? (
        <ol className="roll-log">
          {log.slice(0, 8).map((entry, index) => (
            <li key={`${entry.label}-${index}`}>
              {entry.label}: {entry.total}
              {entry.detail ? ` · ${entry.detail}` : ""}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
