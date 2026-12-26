import Link from "next/link";
import { CheckInForm, type CheckinGoal } from "@/components/check-in-form";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { Notice, Page, Panel } from "@/components/ui";
import { loadViewer, setupMessage } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";
import { companyWeekNumber } from "@/lib/rules/calendar";
import { CHECKIN_TITLE, CHECKIN_WEEKDAY_LEDE } from "@/lib/rules/checkin-week";
import { CLEARANCE_LADDER, clearanceRank, PILLAR_INTERVAL, PILLAR_NAME } from "@/lib/rules/clearance";
import { currentWeekEnd, currentWeekStart, parseDate } from "@/lib/rules/dates";
import { weekWorkoutCount } from "@/lib/rules/week-workouts";
import { isStaff } from "@/lib/types";
import { SirathNewRows } from "@/components/sirath/new-rows";
import { TrainNav } from "@/components/train-nav";
import { loadSirathView } from "@/lib/sirath/load";

export default async function CheckInPage({
  searchParams,
}: {
  searchParams?: Promise<{ as?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const viewer = await loadViewer();
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  const weekStart = currentWeekStart(viewer.today);
  const weekEnd = currentWeekEnd(viewer.today);
  const [sirath, squadResult, mine, goalRows, weekLogs] = await Promise.all([
    loadSirathView(params.as ?? null, params.as ? null : viewer.character?.id ?? null),
    supabase && viewer.character?.squad_id
      ? supabase.from("squads").select("name").eq("id", viewer.character.squad_id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase && viewer.character
      ? supabase
          .from("weekly_checkins")
          .select(
            "id, week_start, score, override_score, workouts, wis, int_mark, cha, note, bonus_count, bonus_activities, injury_sub",
          )
          .eq("character_id", viewer.character.id)
          .order("week_start", { ascending: false })
          .limit(8)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character
      ? supabase
          .from("goals")
          .select("category, title, is_active")
          .eq("character_id", viewer.character.id)
          .eq("is_active", true)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character
      ? supabase
          .from("workout_logs")
          .select("date")
          .eq("character_id", viewer.character.id)
          .gte("date", weekStart)
          .lte("date", weekEnd)
          .then((result) => result.data)
      : Promise.resolve([]),
  ]);
  const squadName = squadResult.data?.name ?? null;
  const checkinGoals: CheckinGoal[] = (goalRows ?? [])
    .filter((goal) => ["wisdom", "intelligence", "charisma", "constitution"].includes(String(goal.category)))
    .map((goal) => ({
      category: goal.category as CheckinGoal["category"],
      title: String(goal.title),
    }));
  const loggedWorkouts = viewer.character ? weekWorkoutCount(weekLogs ?? [], viewer.today) : undefined;
  const companyWeek =
    viewer.today && viewer.config?.cohort_start
      ? companyWeekNumber(parseDate(viewer.today), parseDate(viewer.config.cohort_start))
      : null;
  const rank = clearanceRank(companyWeek);

  return (
    <Page hero tour="check-in" mark={false} title={CHECKIN_TITLE} lede={CHECKIN_WEEKDAY_LEDE} leading={<TrainNav />}>
      <SirathNewRows view={sirath} as={params.as} />
      <p className="span-all text-center">Nobody grades you. It helps your coach support your goals.</p>
      {setup ? <Notice>{setup}</Notice> : null}
      {viewer.beginner ? (
        <Notice>Tap the card that matches your week. You do not need to know the dice.</Notice>
      ) : null}
      {!viewer.userId ? <SignInPrompt /> : null}
      {viewer.userId && viewer.character ? (
        <Panel title="This week">
          <p className="text-mute">Squad {squadName ?? "No squad yet"}.</p>
          <CheckInForm
            today={viewer.today ?? "2027-01-04"}
            staff={isStaff(viewer.role)}
            goals={checkinGoals}
            loggedWorkouts={loggedWorkouts}
          />
        </Panel>
      ) : null}
      <Panel title="Clearance">
        <ul>
          {CLEARANCE_LADDER.map((tier) => (
            <li key={tier.week}>
              {tier.name} · week {tier.week}
            </li>
          ))}
        </ul>
        <p className="text-mute">
          {PILLAR_NAME} follows every {PILLAR_INTERVAL} weeks. Repeats are numbered, {PILLAR_NAME} II, then III.
        </p>
        {rank ? <p>This week: {rank}.</p> : <p className="text-mute">No clearance yet.</p>}
      </Panel>
      <Panel title="Record">
        {(mine ?? []).length === 0 ? <p className="text-mute">No check-ins yet.</p> : null}
        <ul>
          {(mine ?? []).map((row) => (
            <li key={row.id}>
              {row.week_start} · workouts {row.workouts}{isStaff(viewer.role) ? ` · mark ${row.override_score ?? row.score}` : ""}
            </li>
          ))}
        </ul>
        {isStaff(viewer.role) ? (
          <p>
            <Link href="/api/checkins">Export JSON</Link>
          </p>
        ) : null}
      </Panel>
    </Page>
  );
}
