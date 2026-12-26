"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Choice } from "@/components/choice";
import { createGoal, updateGoal } from "@/lib/actions/activity";
import {
  cleanCmartAnswer,
  emptyCmartAnswers,
  mentalGoalSaveError,
  seedCmartAnswers,
  type CmartAnswers,
} from "@/lib/rules/cmart";
import { MENTAL_GOAL_OPTIONS } from "@/lib/rules/first-goal";
import type { ActionResult } from "@/lib/types";

function answersFromPlain(goal: string, details: string, stored: CmartAnswers | null): CmartAnswers {
  const answers = stored ? { ...stored } : emptyCmartAnswers();
  const line = cleanCmartAnswer(goal);
  const extra = cleanCmartAnswer(details);
  answers.cmart_clear = line;
  answers.cmart_measurable = extra || stored?.cmart_measurable || line;
  answers.cmart_attainable = stored?.cmart_attainable || extra || line;
  answers.cmart_relevant = stored?.cmart_relevant || extra || line;
  answers.cmart_timed = stored?.cmart_timed || extra || line;
  return answers;
}

/** One plain goal line, plus optional details. Hidden CMART fields keep scoring intact. */
export function MentalGoalForm({
  required,
  onSaved,
  goalId,
  initialTitle = "",
  initialCategory = "intelligence",
  initialAnswers = null,
  initialDone = false,
  existing = [],
}: {
  required: boolean;
  onSaved: () => void;
  goalId?: string;
  initialTitle?: string;
  initialCategory?: string;
  initialAnswers?: CmartAnswers | null;
  initialDone?: boolean;
  existing?: { id?: string; category: string; title: string }[];
}) {
  const seeded = seedCmartAnswers(initialTitle, initialAnswers);
  const [goal, setGoal] = useState(seeded.cmart_clear);
  const [details, setDetails] = useState(
    [seeded.cmart_measurable, seeded.cmart_attainable, seeded.cmart_relevant, seeded.cmart_timed]
      .filter((value, index, all) => value && all.indexOf(value) === index && value !== seeded.cmart_clear)
      .join(" "),
  );
  const [category, setCategory] = useState(initialCategory);
  const [error, setError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(
    async (_previous: ActionResult | null, formData: FormData) => (goalId ? updateGoal(formData) : createGoal(formData)),
    null as ActionResult | null,
  );
  const savedRef = useRef(onSaved);
  savedRef.current = onSaved;
  useEffect(() => {
    if (state && "ok" in state) savedRef.current();
    if (state && "error" in state) setError(state.error);
  }, [state]);

  const answers = answersFromPlain(goal, details, initialAnswers);

  return (
    <form
      noValidate
      action={formAction}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        const problem = mentalGoalSaveError(answers, category, existing, goalId);
        if (problem) {
          event.preventDefault();
          setError(problem);
          return;
        }
        setError(null);
      }}
    >
      {goalId ? <input type="hidden" name="goal_id" value={goalId} /> : null}
      <label>
        Goal
        <input
          name="cmart_clear"
          value={goal}
          placeholder="Walk for twenty minutes after dinner"
          autoComplete="off"
          onChange={(event) => setGoal(event.target.value)}
        />
      </label>
      <label>
        Details, optional
        <textarea
          value={details}
          placeholder="How you will know, and the day it is due"
          onChange={(event) => setDetails(event.target.value)}
        />
      </label>
      <input type="hidden" name="cmart_measurable" value={answers.cmart_measurable} />
      <input type="hidden" name="cmart_attainable" value={answers.cmart_attainable} />
      <input type="hidden" name="cmart_relevant" value={answers.cmart_relevant} />
      <input type="hidden" name="cmart_timed" value={answers.cmart_timed} />
      <label>
        What this grows
        <select name="category" value={category} onChange={(event) => setCategory(event.target.value)}>
          {MENTAL_GOAL_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {required ? <p className="cmart-ask">Write the goal in your own words. Details can wait.</p> : null}
      <Choice name="marked_done" defaultChecked={initialDone}>
        Done
      </Choice>
      {error ? <p role="alert">{error}</p> : null}
      <button className="primary" type="submit" disabled={pending}>
        {pending ? "Saving" : goalId ? "Save changes" : "Save mental goal"}
      </button>
    </form>
  );
}
