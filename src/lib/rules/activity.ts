/** Workout bank pools. Cardio, conditioning, and a bad-day minimum count toward Constitution. */

export type WorkoutBankPool = "physical" | "constitution";

export function bankPoolForWorkout(input: {
  type?: string | null;
  bankPool?: string | null;
  badDay?: boolean;
}): WorkoutBankPool {
  const pool = (input.bankPool ?? "").trim().toLowerCase();
  if (pool === "constitution") return "constitution";
  const type = (input.type ?? "").trim().toLowerCase();
  if (input.badDay || type === "cardio" || type === "conditioning" || type === "con") return "constitution";
  return "physical";
}
