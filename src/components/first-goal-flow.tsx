"use client";

import { useState } from "react";
import {
  DAY_CHOICES,
  FIRST_GOAL_TILES,
  finishedFirstGoal,
  signupPrompt,
  smallerHabit,
  type FirstGoalTile,
} from "@/lib/rules/first-goal";
import { CMART_CHECKS } from "@/lib/rules/cmart";

export type FirstGoalSave = {
  category: FirstGoalTile;
  title: string;
  days: number;
  answers: Record<string, string>;
};

export function FirstGoalFlow({
  signupGoals = [],
  initialTile,
  onSave,
}: {
  signupGoals?: string[];
  initialTile?: string;
  onSave: (goal: FirstGoalSave) => Promise<string | null>;
}) {
  const prompt = signupPrompt(signupGoals);
  const [useSignup, setUseSignup] = useState(false);
  const [tile, setTile] = useState<FirstGoalTile | null>(
    FIRST_GOAL_TILES.some((item) => item.id === initialTile) ? (initialTile as FirstGoalTile) : null,
  );
  const [action, setAction] = useState("");
  const [days, setDays] = useState<number | null>(null);
  const [confidence, setConfidence] = useState<"yes" | "probably" | "unsure" | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<ReturnType<typeof finishedFirstGoal> | null>(null);
  const chosen = FIRST_GOAL_TILES.find((item) => item.id === tile) ?? null;
  const smaller = action && days ? smallerHabit(action, days) : null;

  async function save(nextAction: string, nextDays: number, nextConfidence: "yes" | "probably" | "unsure") {
    if (!tile) return;
    const finished = finishedFirstGoal({
      category: tile,
      action: nextAction,
      days: nextDays,
      confidence: nextConfidence,
    });
    const message = await onSave({
      category: tile,
      title: finished.title,
      days: nextDays,
      answers: finished.answers,
    });
    if (message) {
      setError(message);
      return;
    }
    setSaved(finished);
    setError(null);
  }

  if (saved) {
    return (
      <article className="paper" data-testid="first-goal-saved">
        <h2>{saved.title}</h2>
        <p>{days ? `${days === 7 ? "Every day" : `${days} days a week`}` : ""}</p>
        <button type="button" className="secondary" onClick={() => setEditing((value) => !value)}>
          Edit details
        </button>
        {editing ? (
          <ul>
            {CMART_CHECKS.map((check) => (
              <li key={check.id}>
                {check.name}: {saved.answers[check.id]}
              </li>
            ))}
          </ul>
        ) : null}
      </article>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-testid="first-goal">
      {prompt ? (
        <p>
          {prompt}{" "}
          <button
            type="button"
            onClick={() => {
              setUseSignup(true);
              setAction(signupGoals[0]?.trim() ?? "");
            }}
          >
            Yes
          </button>
        </p>
      ) : null}
      <div className="choice-grid two first-goal-tiles">
        {FIRST_GOAL_TILES.map((item) => (
          <button
            key={item.id}
            type="button"
            className="first-goal-tile"
            aria-pressed={tile === item.id}
            onClick={() => setTile(item.id)}
          >
            <span className="first-goal-tile-title">{item.title}</span>
            <span className="first-goal-tile-stat">{item.stat}</span>
          </button>
        ))}
      </div>
      {chosen ? (
        <div className="flex flex-col gap-2">
          {chosen.starters.map((starter) => (
            <button key={starter} type="button" onClick={() => setAction(starter)}>
              {starter}
            </button>
          ))}
          <label>
            Write your own
            <input value={action} onChange={(event) => setAction(event.target.value)} />
          </label>
        </div>
      ) : null}
      {action ? (
        <fieldset>
          <legend>How many days a week?</legend>
          <div className="choice-grid" role="radiogroup" aria-label="How many days a week?">
            {DAY_CHOICES.map((choice) => (
              <button key={choice.days} type="button" aria-pressed={days === choice.days} onClick={() => setDays(choice.days)}>
                {choice.label}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}
      {days ? (
        <fieldset>
          <legend>If next week is a bad week, can you still do this?</legend>
          <div className="choice-grid">
            <button type="button" onClick={() => save(action, days, "yes")}>
              Yes, easily
            </button>
            <button type="button" onClick={() => save(action, days, "probably")}>
              Probably
            </button>
            <button type="button" onClick={() => setConfidence("unsure")}>
              Not sure
            </button>
          </div>
          {confidence === "unsure" && smaller ? (
            <button type="button" onClick={() => save(smaller.text, smaller.days, "yes")}>
              Let&apos;s make it smaller: {smaller.text}, {smaller.days === 7 ? "every day" : `${smaller.days} days a week`}
            </button>
          ) : null}
        </fieldset>
      ) : null}
      {useSignup ? null : null}
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}
