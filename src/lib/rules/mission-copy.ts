export const MISSION_TYPE_LABEL: Record<string, string> = {
  contract: "Squad contract",
  campaign: "Campaign",
  barracks: "Barracks challenge",
};

export function missionTypeLabel(type: string | null | undefined): string {
  const key = (type ?? "").trim();
  return MISSION_TYPE_LABEL[key] ?? "Mission";
}

export function missionGroup(input: {
  missionSquadId: string | null | undefined;
  playerSquadId: string | null | undefined;
}): "squad" | "company" | "other" {
  if (!input.missionSquadId) return "company";
  if (input.playerSquadId && input.missionSquadId === input.playerSquadId) return "squad";
  return "other";
}

export function canAddMissionProgress(input: {
  staff: boolean;
  missionSquadId: string | null | undefined;
  playerSquadId: string | null | undefined;
}): boolean {
  if (!input.missionSquadId) return true;
  if (input.playerSquadId && input.missionSquadId === input.playerSquadId) return true;
  return input.staff && !input.playerSquadId;
}
