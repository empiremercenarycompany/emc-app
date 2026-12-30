export type NamedRecord = { id: string; name: string; aliases?: string[] };

function key(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function matchName(name: string, records: NamedRecord[]): NamedRecord | null {
  const needle = key(name);
  if (!needle) return null;
  const hits = records.filter((record) => {
    const names = [record.name, ...(record.aliases ?? [])].map(key);
    return names.includes(needle);
  });
  return hits.length === 1 ? hits[0] : null;
}

export function unmatchedNames(names: string[], records: NamedRecord[]): string[] {
  return names.filter((name) => !matchName(name, records));
}

export type SessionCandidate = {
  id: string;
  title: string;
  sessionDate: string | null;
  scheduledAt: string | null;
  squadId: string | null;
};

export type SquadCandidate = { id: string; name: string };

export function matchSession(
  input: { sessionDate: string | null; startTime: string | null; squads: string[] },
  sessions: SessionCandidate[],
  squads: SquadCandidate[],
): { sessionId: string; squadIds: string[] } | { error: string } {
  if (!input.sessionDate) return { error: "The prep has no session date to match." };
  const squadIds = input.squads
    .map((name) => matchName(name, squads)?.id)
    .filter((id): id is string => Boolean(id));
  if (input.squads.length > 0 && squadIds.length !== input.squads.length) {
    return { error: "One or more squads in the prep could not be matched." };
  }
  let hits = sessions.filter((session) => session.sessionDate === input.sessionDate);
  if (squadIds.length === 1) {
    const bySquad = hits.filter((session) => !session.squadId || session.squadId === squadIds[0]);
    if (bySquad.length) hits = bySquad;
  }
  if (hits.length === 1) return { sessionId: hits[0].id, squadIds };
  if (hits.length === 0) return { error: "No session matches that date." };
  return { error: "More than one session matches that date. The prep is waiting in the inbox." };
}
