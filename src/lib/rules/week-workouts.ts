import { workoutMark } from "./checkin";
import { currentWeekEnd, currentWeekStart } from "./dates";

export type WeekWorkoutLog = {
  date: string;
  exercise?: string | null;
  type?: string | null;
};

/** Logs whose date falls in the company week that contains `today`. */
export function logsInCompanyWeek(logs: readonly WeekWorkoutLog[], today: string | null): WeekWorkoutLog[] {
  const start = currentWeekStart(today);
  const end = currentWeekEnd(today);
  return logs.filter((log) => {
    const day = String(log.date).slice(0, 10);
    return day >= start && day <= end;
  });
}

export function weekWorkoutCount(logs: readonly WeekWorkoutLog[], today: string | null): number {
  return logsInCompanyWeek(logs, today).length;
}

export function workoutCountLine(count: number): string {
  if (count <= 0) return "No workouts logged this week yet.";
  if (count === 1) return "1 workout logged this week.";
  return `${count} workouts logged this week.`;
}

export function checkinWorkoutLine(count: number): string {
  if (count <= 0) {
    return "No workouts logged this week yet. Record work in Train first. This Friday check-in uses that same weekly count, so you do not enter the workouts twice.";
  }
  return `${workoutCountLine(count)} This Friday check-in uses that same weekly count. You do not enter the workouts again.`;
}

export function loggedCheckinMark(count: number): 0 | 1 | 2 {
  return workoutMark(count);
}

/** Cardio, conditioning, or a Constitution bank. Used for the Do the cardio goal. */
export function isCardioWorkout(input: {
  type?: string | null;
  bankPool?: string | null;
  attribute?: string | null;
}): boolean {
  const type = (input.type ?? "").trim().toLowerCase();
  const pool = (input.bankPool ?? "").trim().toLowerCase();
  const attribute = (input.attribute ?? "").trim().toLowerCase();
  return type === "cardio" || type === "conditioning" || pool === "constitution" || attribute === "con";
}

export function shouldMarkCardioGoal(input: { constitutionGoalId?: string | null; cardio: boolean }): boolean {
  return input.constitutionGoalId === "cardio" && input.cardio;
}

export function workoutGoalNote(input: { count: number; cardioMarked: boolean }): string {
  const week = `${workoutCountLine(input.count)} Friday check-in will use this count.`;
  if (!input.cardioMarked) return week;
  return `${week} Do the cardio is logged for this week.`;
}
