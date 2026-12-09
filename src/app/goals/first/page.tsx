import { redirect } from "next/navigation";
import { FirstGoalFlow, type FirstGoalSave } from "@/components/first-goal-flow";
import { Page } from "@/components/ui";
import { createFirstGoal } from "@/lib/actions/activity";
import { loadViewer } from "@/lib/company";
import { GOAL_COACH_LINE } from "@/lib/rules/first-goal";

async function save(goal: FirstGoalSave) {
  "use server";
  const result = await createFirstGoal(goal);
  if ("error" in result) return result.error;
  return null;
}

export default async function FirstGoalPage({
  searchParams,
}: {
  searchParams?: Promise<{ area?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!viewer.character) redirect("/character/new");
  return (
    <Page title="Your first goal" lede={GOAL_COACH_LINE}>
      <FirstGoalFlow signupGoals={viewer.intake?.goals ?? []} initialTile={params.area} onSave={save} />
    </Page>
  );
}
