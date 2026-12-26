"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import { submitCheckin } from "@/lib/actions/campaign";
import { Choice } from "@/components/choice";
import { checkinSubmitLocked } from "@/lib/rules/checkin-discord";
import { CHECKIN_WEEKEND_CLOSED, checkinIsClosed, checkinWeekToFile } from "@/lib/rules/checkin-week";
import { workoutsForMark } from "@/lib/rules/checkin";
import { checkinWorkoutLine, loggedCheckinMark } from "@/lib/rules/week-workouts";
import type { ActionResult } from "@/lib/types";

export type CheckinGoal = {
  category: "wisdom" | "intelligence" | "charisma" | "constitution";
  title: string;
};

const AREAS = [
  { category: "wisdom", field: "wis", na: "wis_na", label: "Wisdom" },
  { category: "intelligence", field: "int_mark", na: "int_na", label: "Intelligence" },
  { category: "charisma", field: "cha", na: "cha_na", label: "Charisma" },
] as const;

type Mark = 0 | 1 | 2;
type Answer = "met" | "no" | "skip" | null;

const WORKOUTS: { mark: Mark; label: string }[] = [
  { mark: 0, label: "0 to 1 sessions" },
  { mark: 1, label: "2 sessions" },
  { mark: 2, label: "3 or more sessions" },
];

export function CheckInForm({
  today,
  staff = false,
  goals = [],
  loggedWorkouts,
}: {
  today: string;
  staff?: boolean;
  goals?: CheckinGoal[];
  /** Workouts already recorded this week. Prefills the session card. */
  loggedWorkouts?: number;
}) {
  const closed = checkinIsClosed(today, staff);
  const week = checkinWeekToFile(today);
  const submitLock = useRef(false);
  const [workouts, setWorkouts] = useState<Mark | null>(
    loggedWorkouts == null ? null : loggedCheckinMark(loggedWorkouts),
  );
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [state, formAction, pending] = useActionState(
    async (_previous: ActionResult | null, formData: FormData) => {
      const result = await submitCheckin(formData);
      if (!result || "error" in result) submitLock.current = false;
      return result;
    },
    null,
  );
  const filed = Boolean(state && "ok" in state);
  const locked = checkinSubmitLocked({ pending, filed });

  if (closed) {
    return <p data-testid="checkin-closed">{CHECKIN_WEEKEND_CLOSED}</p>;
  }

  const constitution = goals.find((goal) => goal.category === "constitution");
  const ready =
    workouts !== null &&
    AREAS.every((area) => {
      const answer = answers[area.category];
      return answer === "met" || answer === "no" || answer === "skip";
    });

  return (
    <form
      action={formAction}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        if (submitLock.current || locked || !ready) {
          event.preventDefault();
          return;
        }
        submitLock.current = true;
      }}
    >
      <input type="hidden" name="week_start" value={week} />
      <fieldset className="paper" disabled={locked}>
        <legend className="sheet-name">Workouts</legend>
        {loggedWorkouts != null ? <p>{checkinWorkoutLine(loggedWorkouts)}</p> : null}
        <p>How many sessions did you get in this week?</p>
        <div className="choice-grid three" role="radiogroup" aria-label="Workouts">
          {WORKOUTS.map((option) => (
            <button
              key={option.mark}
              type="button"
              aria-pressed={workouts === option.mark}
              onClick={() => setWorkouts(option.mark)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>
      {ready && workouts !== null ? <input type="hidden" name="workouts" value={workoutsForMark(workouts)} /> : null}
      {AREAS.map((area) => {
        const goal = goals.find((item) => item.category === area.category);
        const answer = answers[area.category] ?? null;
        return (
          <fieldset key={area.category} className="paper" disabled={locked}>
            <legend className="sheet-name">{area.label}</legend>
            {goal ? (
              <>
                <p>
                  {goal.title}. How did it go?
                </p>
                <div className="choice-grid two" role="radiogroup" aria-label={area.label}>
                  <button type="button" aria-pressed={answer === "met"} onClick={() => setAnswers({ ...answers, [area.category]: "met" })}>
                    Yes, I met it
                  </button>
                  <button type="button" aria-pressed={answer === "no"} onClick={() => setAnswers({ ...answers, [area.category]: "no" })}>
                    Not this week. That&apos;s okay.
                  </button>
                </div>
                {answer === "met" ? <input type="hidden" name={area.field} value="on" /> : null}
              </>
            ) : (
              <>
                <p>No goal here yet</p>
                <div className="flex flex-wrap gap-2">
                  <Link className="button" href={`/goals/first?area=${area.category}`}>
                    Set a goal for this area
                  </Link>
                  <button type="button" aria-pressed={answer === "skip"} onClick={() => setAnswers({ ...answers, [area.category]: "skip" })}>
                    Skip this one
                  </button>
                </div>
                {answer === "skip" ? <input type="hidden" name={area.na} value="on" /> : null}
              </>
            )}
          </fieldset>
        );
      })}
      <p>
        <Link href="/goals">Sleep and food{constitution ? `: ${constitution.title}` : ""}</Link>
      </p>
      <details className="border border-bronze p-3">
        <summary>Anything else?</summary>
        <fieldset className="mt-3 flex flex-col gap-3" disabled={locked}>
          <label>
            Note
            <textarea name="note" />
          </label>
          <Choice name="injury_sub">Injury or at-home substitution</Choice>
        </fieldset>
      </details>
      <button className="primary" disabled={locked || !ready} type="submit" aria-busy={pending}>
        {pending ? "Saving" : filed ? "Filed" : "File your check-in"}
      </button>
      {state && "error" in state ? <p role="alert">{state.error}</p> : null}
      {state && "ok" in state ? <p role="status">{state.note ?? "Filed. Thank you."}</p> : null}
    </form>
  );
}
