"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { addDays } from "@/lib/rules/showed-up";

const HIDE_KEY = "emc-first-week-hide";

export function firstWeekVisible(input: {
  today: string;
  createdOn: string;
  cohortStart: string;
  goalSet: boolean;
  workLogged: boolean;
  checkinFiled: boolean;
}): boolean {
  if (input.goalSet && input.workLogged && input.checkinFiled) return false;
  const anchor = input.createdOn > input.cohortStart ? input.createdOn : input.cohortStart;
  return input.today <= addDays(anchor, 7);
}

export function FirstWeekCard({
  today,
  createdOn,
  cohortStart,
  goalSet,
  workLogged,
  checkinFiled,
  needsExperience,
}: {
  today: string;
  createdOn: string;
  cohortStart: string;
  goalSet: boolean;
  workLogged: boolean;
  checkinFiled: boolean;
  needsExperience: boolean;
}) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    setHidden(window.localStorage.getItem(HIDE_KEY) === today);
  }, [today]);
  if (hidden || !firstWeekVisible({ today, createdOn, cohortStart, goalSet, workLogged, checkinFiled })) return null;
  const dayOne = createdOn > cohortStart;
  const steps = [
    { done: goalSet, label: "Set your first goal (about a minute)", href: "/goals/first" },
    { done: workLogged, label: "Log something you did (any workout counts)", href: "/work" },
    { done: checkinFiled, label: "Friday: your first check-in (a minute, nobody grades you)", href: "/check-in" },
  ];
  return (
    <section className="paper span-all" data-testid="first-week">
      <p className="eyebrow">{dayOne ? "Day 1" : "Your first week"}</p>
      <h2>Your first week</h2>
      <ol>
        {steps.map((step) => (
          <li key={step.href}>
            {step.done ? "Done. " : ""}
            <Link href={step.href}>{step.label}</Link>
          </li>
        ))}
      </ol>
      <p>Saturday is the table. Your coach marks you present and asks about your goal. You do not need to know D&amp;D or the gym.</p>
      {needsExperience ? (
        <p>
          <Link href="/intake">D&amp;D: never, a few times, lots. Gym: new, some, regular.</Link>
        </p>
      ) : null}
      <button
        type="button"
        className="secondary"
        onClick={() => {
          window.localStorage.setItem(HIDE_KEY, today);
          setHidden(true);
        }}
      >
        Hide for today
      </button>
    </section>
  );
}
