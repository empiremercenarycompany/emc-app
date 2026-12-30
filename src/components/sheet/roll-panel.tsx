"use client";

import { useState } from "react";
import { rollDice, type DiceRoll } from "@/lib/rules/dice";

export type RollRequest = {
  label: string;
  expression: string;
  breakdown: string;
  critMin?: number;
};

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

  function roll() {
    const next = rollDice(request.expression, {
      advantage: mode === "advantage",
      disadvantage: mode === "disadvantage",
    });
    setResult(next);
    const natural = next.kept[0] ?? 0;
    const crit = request.critMin && natural >= request.critMin ? " Critical." : "";
    onLog({
      label: request.label,
      total: next.total,
      detail: `${next.rolls.join(", ")}${next.otherRolls ? ` / ${next.otherRolls.join(", ")}` : ""} · ${mode}${crit}`,
    });
  }

  return (
    <div className="roll-panel">
      <p className="sheet-plain">{request.breakdown}</p>
      <div className="action-filters" role="group" aria-label="Roll mode">
        {(["normal", "advantage", "disadvantage"] as const).map((item) => (
          <button key={item} type="button" className={mode === item ? "is-on" : undefined} aria-pressed={mode === item} onClick={() => setMode(item)}>
            {item === "normal" ? "Normal" : item === "advantage" ? "Advantage" : "Disadvantage"}
          </button>
        ))}
      </div>
      <button type="button" className="primary" onClick={roll}>
        Roll {request.expression}
      </button>
      {result ? (
        <p className="roll-total" role="status">
          {result.total}
          {request.critMin && (result.kept[0] ?? 0) >= request.critMin ? " · critical" : ""}
        </p>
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
