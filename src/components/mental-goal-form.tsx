"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Choice } from "@/components/choice";
import { createGoal, updateGoal } from "@/lib/actions/activity";
import {
  CMART_CHECKS,
  cmartProse,
  goalFromAnswers,
  mentalGoalCounts,
  mentalGoalSaveError,
  readCmartAnswers,
  seedCmartAnswers,
  type CmartAnswers,
  type CmartId,
} from "@/lib/rules/cmart";
import { MENTAL_GOAL_OPTIONS } from "@/lib/rules/first-goal";
import type { ActionResult } from "@/lib/types";

/** One prompt per CMART part. The answers become the goal. */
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
  const [answers, setAnswers] = useState(() => seedCmartAnswers(initialTitle, initialAnswers));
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

  const built = goalFromAnswers(answers);
  const prose = cmartProse(answers);
  const counts = mentalGoalCounts(required, answers);

  function setAnswer(id: CmartId, value: string) {
    setAnswers((current) => ({ ...current, [id]: value }));
  }

  return (
    <form
      noValidate
      action={formAction}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        const data = new FormData(event.currentTarget);
        const problem = mentalGoalSaveError(readCmartAnswers(data), String(data.get("category") ?? ""), existing, goalId);
        if (problem) {
          event.preventDefault();
          setError(problem);
          return;
        }
        setError(null);
      }}
    >
      {goalId ? <input type="hidden" name="goal_id" value={goalId} /> : null}
      <p className="cmart-ask">Answer each part in your own words. Your answers become the goal.</p>
      {CMART_CHECKS.map((check) => (
        <label key={check.id} className="cmart-part">
          <span className="cmart-name" id={`${check.id}-name`}>
            {check.name}
          </span>
          <span className="cmart-ask" id={`${check.id}-ask`}>
            {check.ask}
          </span>
          <input
            name={check.id}
            value={answers[check.id]}
            placeholder={check.example}
            aria-labelledby={`${check.id}-name ${check.id}-ask`}
            autoComplete="off"
            onChange={(event) => setAnswer(check.id, event.target.value)}
          />
        </label>
      ))}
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
      {built.title ? (
        <div className="cmart-preview">
          <p className="cmart-name">Your goal</p>
          <p className="cmart-ask">{built.title}</p>
          {prose ? <p className="cmart-ask goal-detail">{prose}</p> : null}
        </div>
      ) : null}
      {required && built.title && !counts ? (
        <p className="cmart-ask">You can save now. It counts once every part has an answer.</p>
      ) : null}
      {!required ? <p className="cmart-ask">These parts are optional right now.</p> : null}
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
