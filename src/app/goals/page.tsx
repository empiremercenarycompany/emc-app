import { GoalsBoard, type GoalView, type RewardView } from "@/components/goals-board";
import { GoalsNav } from "@/components/goals-nav";
import { GrowthSlots } from "@/components/growth-slots";
import { Notice, Page } from "@/components/ui";
import { loadViewer, setupMessage } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";
import { GOAL_REWARD_BUFF_SEED, LEVEL_FOUR_STEPS_DEFAULT, levelFourProgress, showsLevelFourProgress } from "@/lib/rules/level-four";
import {
  constitutionGoalCurrent,
  constitutionGoalOption,
  constitutionStatusLine,
  CON_GOAL_SCORE_MIN_DEFAULT,
} from "@/lib/rules/constitution-goal";
import { cmartRequired, parseCmartAnswers, visibleCmartDescription } from "@/lib/rules/cmart";
import { currentWeekEnd, currentWeekStart } from "@/lib/rules/dates";
import { logsInCompanyWeek, type WeekWorkoutLog } from "@/lib/rules/week-workouts";
import { isLogApprover } from "@/lib/types";

const CATEGORIES = [
  ["constitution", "Nutrition and sleep"],
  ["intelligence", "Intelligence"],
  ["wisdom", "Wisdom"],
  ["charisma", "Charisma"],
] as const;

type GoalRow = {
  id: string;
  title: string;
  category: string;
  description: string | null;
  is_active: boolean;
  is_long_term: boolean;
  parent_id: string | null;
  created_at?: string;
  completed_at: string | null;
  marked_done?: boolean;
  period_start: string | null;
  period_end: string | null;
  cmart_clear?: boolean;
  cmart_measurable?: boolean;
  cmart_attainable?: boolean;
  cmart_relevant?: boolean;
  cmart_timed?: boolean;
};

export default async function GoalsPage() {
  const viewer = await loadViewer();
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  const weekStart = currentWeekStart(viewer.today);
  const weekEnd = currentWeekEnd(viewer.today);
  const [goals, rewards, logRows, buffRows, weekLogs, conWeekResult, slots] = await Promise.all([
    supabase && viewer.character
      ? supabase
          .from("goals")
          .select(
            "id, title, category, description, is_active, is_long_term, parent_id, created_at, completed_at, marked_done, period_start, period_end, cmart_clear, cmart_measurable, cmart_attainable, cmart_relevant, cmart_timed",
          )
          .eq("character_id", viewer.character.id)
          .order("created_at", { ascending: false })
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character
      ? supabase
          .from("goal_rewards")
          .select("id, goal_id, status, buff_id, buff_other, story_reward")
          .eq("character_id", viewer.character.id)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character
      ? supabase
          .from("goal_logs")
          .select("goal_id, status, points_awarded")
          .eq("character_id", viewer.character.id)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase
      ? supabase.from("goal_reward_buffs").select("id, name, enabled").eq("enabled", true).order("sort_order").then((result) => result.data)
      : Promise.resolve(null),
    supabase && viewer.character
      ? supabase
          .from("workout_logs")
          .select("date, exercise, type")
          .eq("character_id", viewer.character.id)
          .gte("date", weekStart)
          .lte("date", weekEnd)
          .order("date", { ascending: false })
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.character?.constitution_goal_id
      ? supabase
          .from("constitution_goal_weeks")
          .select("week_start, option_id")
          .eq("character_id", viewer.character.id)
          .eq("week_start", weekStart)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase && viewer.character
      ? supabase
          .from("attribute_point_ledger")
          .select("pool, sealed_at, points_awarded, reversed_at")
          .eq("character_id", viewer.character.id)
          .then((result) => result.data)
      : Promise.resolve([]),
  ]);
  const locked = new Set<string>();
  for (const log of (logRows ?? []) as { goal_id: string | null; status: string | null; points_awarded: number | null }[]) {
    if (!log.goal_id) continue;
    if (log.status === "awarded" || log.status === "bonus" || Number(log.points_awarded) > 0) locked.add(log.goal_id);
  }
  for (const reward of (rewards ?? []) as { goal_id: string; status: string }[]) {
    if (reward.status === "recorded") locked.add(reward.goal_id);
  }
  const buffs = (buffRows ?? [...GOAL_REWARD_BUFF_SEED]).map((row) => ({ id: row.id, name: row.name }));
  const rows = (goals ?? []) as GoalRow[];
  const workoutsThisWeek = logsInCompanyWeek((weekLogs ?? []) as WeekWorkoutLog[], viewer.today);
  const conWeek = conWeekResult.data;
  const conOption = constitutionGoalOption(viewer.character?.constitution_goal_id);
  const scoreMin = viewer.config?.con_goal_score_min ?? CON_GOAL_SCORE_MIN_DEFAULT;
  const conStatus =
    viewer.character && conOption
      ? constitutionStatusLine({
          condition: conOption.condition,
          score: viewer.character.constitution,
          unspent: viewer.character.constitution_points,
          scoreMin,
          current: constitutionGoalCurrent({
            choiceId: viewer.character.constitution_goal_id ?? null,
            markedWeek: conWeek && conWeek.option_id === viewer.character.constitution_goal_id ? conWeek.week_start : null,
            weekStart,
          }),
          chosen: true,
        })
      : null;
  const finishedSteps = rows.filter((goal) => goal.parent_id && goal.completed_at).length;
  const toward =
    viewer.character && showsLevelFourProgress(viewer.character.level)
      ? levelFourProgress(finishedSteps, viewer.config?.level_four_steps_required ?? LEVEL_FOUR_STEPS_DEFAULT)
      : null;
  const views: GoalView[] = rows.map((goal) => ({
    id: goal.id,
    title: goal.title,
    category: goal.category,
    categoryLabel: CATEGORIES.find(([value]) => value === goal.category)?.[1] ?? goal.category,
    description: visibleCmartDescription(goal.description),
    cmartAnswers: parseCmartAnswers(goal.description),
    active: goal.is_active,
    longTerm: goal.is_long_term,
    parentId: goal.parent_id,
    createdAt: goal.created_at ?? "",
    completed: Boolean(goal.completed_at),
    markedDone: Boolean(goal.marked_done),
    periodLabel: goal.period_start ? `${goal.period_start} to ${goal.period_end ?? ""}` : null,
    chips: [
      goal.cmart_clear ? "C" : "",
      goal.cmart_measurable ? "M" : "",
      goal.cmart_attainable ? "A" : "",
      goal.cmart_relevant ? "R" : "",
      goal.cmart_timed ? "T" : "",
    ].filter(Boolean),
    editable: !locked.has(goal.id),
  }));
  const rewardViews: RewardView[] = ((rewards ?? []) as {
    id: string;
    goal_id: string;
    status: string;
    buff_id: string | null;
    buff_other: string | null;
    story_reward: string | null;
  }[]).map((reward) => ({
    id: reward.id,
    goalId: reward.goal_id,
    status: reward.status,
    buffName: reward.buff_other || buffs.find((buff) => buff.id === reward.buff_id)?.name || null,
    story: reward.story_reward,
  }));

  return (
    <Page
      tour="goals"
      title="Goals"
      lede="Nutrition and sleep feed Constitution. Mental goals feed Intelligence through skill and study, or Wisdom through mindfulness. Social goals feed Charisma."
      mark={false}
      leading={<GoalsNav />}
    >
      {setup ? <Notice>{setup}</Notice> : null}
      <GrowthSlots
        rows={(slots ?? []).map((row) => ({
          pool: row.pool,
          sealedAt: row.sealed_at,
          amount: Number(row.points_awarded),
          reversedAt: row.reversed_at,
        }))}
      />
      <GoalsBoard
        signedIn={Boolean(viewer.userId)}
        hasCharacter={Boolean(viewer.character)}
        level={viewer.character?.level ?? null}
        today={viewer.today}
        cmartOn={cmartRequired(viewer.config?.mental_goal_cmart)}
        conChoice={viewer.character?.constitution_goal_id ?? null}
        conStatus={conStatus}
        towardLabel={toward?.label ?? null}
        goals={views}
        rewards={rewardViews}
        canRecord={isLogApprover(viewer.role)}
        buffs={buffs}
        workoutsThisWeek={workoutsThisWeek}
      />
    </Page>
  );
}
