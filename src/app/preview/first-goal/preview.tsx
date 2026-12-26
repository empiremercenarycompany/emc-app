"use client";

import { useState } from "react";
import { FirstGoalFlow } from "@/components/first-goal-flow";
import { Page } from "@/components/ui";
import { GOAL_COACH_LINE } from "@/lib/rules/first-goal";

export function FirstGoalPreview() {
  const [saved, setSaved] = useState(false);
  return (
    <Page title="Your first goal" lede={GOAL_COACH_LINE}>
      <FirstGoalFlow
        signupGoals={["Sleep 7 hours"]}
        onSave={async () => {
          setSaved(true);
          return null;
        }}
      />
      {saved ? (
        <p data-testid="home-tick">
          Done. Set your first goal.
        </p>
      ) : null}
    </Page>
  );
}
