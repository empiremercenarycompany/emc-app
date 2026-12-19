import type { SupabaseClient } from "@supabase/supabase-js";
import { currentWeekEnd, currentWeekStart } from "@/lib/rules/dates";
import {
  isCardioWorkout,
  shouldMarkCardioGoal,
  weekWorkoutCount,
  workoutGoalNote,
} from "@/lib/rules/week-workouts";
import type { Impact } from "@/lib/types";

type WorkoutHint = {
  type?: string | null;
  bankPool?: string | null;
  libraryWorkoutId?: string | null;
};

/** After a workout log, count this week's work and mark Do the cardio when that is the goal. */
export async function withWorkoutGoalProgress(
  supabase: SupabaseClient,
  impact: Impact,
  hint: WorkoutHint,
): Promise<Impact> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return impact;

  const { data: character } = await supabase
    .from("characters")
    .select("id, constitution_goal_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (!character) return impact;

  const { data: todayValue } = await supabase.rpc("company_today");
  const today = typeof todayValue === "string" ? todayValue.slice(0, 10) : null;
  const weekStart = currentWeekStart(today);
  const weekEnd = currentWeekEnd(today);
  const { data: logs } = await supabase
    .from("workout_logs")
    .select("date")
    .eq("character_id", character.id)
    .gte("date", weekStart)
    .lte("date", weekEnd);
  const count = weekWorkoutCount(logs ?? [], today);

  let attribute: string | null = null;
  if (hint.libraryWorkoutId) {
    const { data: drill } = await supabase
      .from("workout_library")
      .select("attribute")
      .eq("id", hint.libraryWorkoutId)
      .maybeSingle();
    attribute = drill?.attribute ?? null;
  }
  const cardio = isCardioWorkout({ type: hint.type, bankPool: hint.bankPool, attribute });
  let cardioMarked = false;
  if (shouldMarkCardioGoal({ constitutionGoalId: character.constitution_goal_id, cardio })) {
    const { error } = await supabase.rpc("log_constitution_week");
    cardioMarked = !error;
  }

  return {
    ...impact,
    week_workouts: count,
    goal_note: workoutGoalNote({ count, cardioMarked }),
  };
}
