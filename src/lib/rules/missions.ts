/** Missions a player can see, and the guard against counting the same work twice. */

export function missionVisibleToSquad(input: {
  staff: boolean;
  missionSquadId: string | null | undefined;
  playerSquadId: string | null | undefined;
}): boolean {
  if (input.staff) return true;
  if (!input.missionSquadId) return true;
  return Boolean(input.playerSquadId) && input.playerSquadId === input.missionSquadId;
}

export function filterMissionsForSquad<T extends { squad_id?: string | null }>(
  missions: readonly T[],
  input: { staff: boolean; playerSquadId: string | null | undefined },
): T[] {
  return missions.filter((mission) =>
    missionVisibleToSquad({
      staff: input.staff,
      missionSquadId: mission.squad_id,
      playerSquadId: input.playerSquadId,
    }),
  );
}

export const MANUAL_PROGRESS_GUARD =
  "Add progress only for work that Train did not already count toward this mission. If you logged the work in Train and linked this mission, do not add it again here.";

export function automaticProgressCopy(sourceType: string | null | undefined): string | null {
  if (sourceType === "workout_logs") return "Your logged workouts count here automatically.";
  if (sourceType === "goal_logs") return "Your logged goal completions count here automatically.";
  if (sourceType === "weekly_checkins") return "Your weekly check-ins count here automatically.";
  return null;
}

export function manualProgressBlocked(confirm: string | null | undefined): string | null {
  if ((confirm ?? "").trim().toLowerCase() === "yes") return null;
  return "Confirm that this progress is not already counted from Train.";
}
