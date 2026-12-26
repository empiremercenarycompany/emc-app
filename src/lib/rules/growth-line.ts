export type GrowthOutcome = "awarded" | "pending" | "capped" | "before_launch" | "not_cohort" | "window" | "closed";

const POOL_LABEL: Record<string, string> = {
  physical: "Workouts",
  constitution: "Sleep and food",
  mental: "Mind",
  social: "People",
  free: "Attendance",
};

export function poolLabel(pool: string | null | undefined): string {
  if (!pool) return "Growth";
  return POOL_LABEL[pool] ?? "Growth";
}

/** One honest line after a log. No red text. */
export function backfillWindowLine(days: number): string {
  const window = Math.max(0, Math.floor(days));
  return `A log can earn Growth if its date is within the last ${window} days. Older logs still save, and your coach can see them.`;
}

export function growthLogLine(input: {
  outcome?: string | null;
  delta?: number | null;
  pool?: string | null;
  status?: string | null;
  windowDays?: number | null;
}): string {
  const outcome = input.outcome || (input.status === "pending" ? "pending" : input.status === "awarded" ? "awarded" : "");
  const label = poolLabel(input.pool);
  const amount = input.delta && input.delta > 0 ? input.delta : 1;
  if (outcome === "awarded" || outcome === "pending") {
    return `Logged. +${amount} ${label} Growth (awaiting seal). Your coach seals it at Saturday's table.`;
  }
  if (outcome === "capped") {
    return `Logged. ${label} Growth is full for this week and resets Saturday. This still counts with your coach.`;
  }
  if (outcome === "before_launch" || outcome === "closed") {
    return "Logged. Growth starts January 1.";
  }
  if (outcome === "window") {
    const days = input.windowDays && input.windowDays > 0 ? Math.floor(input.windowDays) : 14;
    return `Logged. This date is outside the ${days}-day Growth window, so it does not earn Growth. ${backfillWindowLine(days)}`;
  }
  return "Logged. Your coach can see it.";
}

export type SlotState = "empty" | "awaiting" | "sealed";

export const GROWTH_SLOTS = [
  { id: "physical", label: "Workouts" },
  { id: "constitution", label: "Sleep and food" },
  { id: "mental", label: "Mind" },
  { id: "social", label: "People" },
  { id: "free", label: "Attendance" },
] as const;

export function growthSlotStates(
  rows: { pool: string | null; sealedAt: string | null; reversedAt?: string | null; amount: number }[],
): Record<string, SlotState> {
  const states: Record<string, SlotState> = {
    physical: "empty",
    constitution: "empty",
    mental: "empty",
    social: "empty",
    free: "empty",
  };
  for (const row of rows) {
    if (!row.pool || row.reversedAt || row.amount <= 0 || !(row.pool in states)) continue;
    if (row.sealedAt) {
      if (states[row.pool] === "empty") states[row.pool] = "sealed";
    } else {
      states[row.pool] = "awaiting";
    }
  }
  return states;
}
