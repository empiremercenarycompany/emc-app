import { parseClockMinutes } from "@/lib/dm-dashboard/clock";
import { squadAliases, squadCanonicalCode, squadNameKey } from "@/lib/dm-dashboard/squad-aliases";

export type NamedRecord = { id: string; name: string; aliases?: string[] };

function key(value: string): string {
  return squadNameKey(value);
}

function squadKey(value: string): string {
  return squadCanonicalCode(value) ?? "";
}

function recordNames(record: NamedRecord, loose: boolean): string[] {
  const names = [record.name, ...(record.aliases ?? []), ...squadAliases(record.name)];
  return names.map((item) => (loose ? squadKey(item) : key(item)));
}

export function matchName(name: string, records: NamedRecord[]): NamedRecord | null {
  const exact = key(name);
  if (!exact) return null;
  const queryCode = squadKey(name);
  const exactHits = records.filter((record) => {
    const names = recordNames(record, false);
    return names.includes(exact) || names.includes(queryCode) || squadKey(record.name) === queryCode;
  });
  if (exactHits.length === 1) return exactHits[0];
  if (exactHits.length > 1) return null;
  const loose = squadKey(name);
  const looseHits = records.filter((record) => recordNames(record, true).includes(loose) || squadKey(record.name) === loose);
  return looseHits.length === 1 ? looseHits[0] : null;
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

export type SquadCandidate = { id: string; name: string; aliases?: string[] };

export { squadAliases };

export function denverClockMinutes(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = Number(parts.find((part) => part.type === "hour")?.value);
  const minute = Number(parts.find((part) => part.type === "minute")?.value);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return hour * 60 + minute;
}

export function matchSession(
  input: { sessionDate: string | null; startTime: string | null; squads: string[]; sessionsAll?: boolean },
  sessions: SessionCandidate[],
  squads: SquadCandidate[],
): { sessionId: string; squadIds: string[] } | { sessionIds: string[]; squadIds: string[] } | { error: string } {
  if (!input.sessionDate) return { error: "The prep has no session date to match." };
  if (input.sessionsAll) {
    const hits = sessions.filter((session) => session.sessionDate === input.sessionDate);
    if (hits.length === 0) return { error: "No session matches that date." };
    return { sessionIds: hits.map((session) => session.id), squadIds: [] };
  }
  const startMinutes = parseClockMinutes(input.startTime);
  if (startMinutes == null) return { error: "The prep has no start time to match." };
  const squadIds = input.squads
    .map((name) => matchName(name, squads)?.id)
    .filter((id): id is string => Boolean(id));
  if (input.squads.length > 0 && squadIds.length !== input.squads.length) {
    return { error: "One or more squads in the prep could not be matched." };
  }
  let hits = sessions.filter(
    (session) => session.sessionDate === input.sessionDate && denverClockMinutes(session.scheduledAt) === startMinutes,
  );
  if (squadIds.length > 0) {
    hits = hits.filter((session) => session.squadId != null && squadIds.includes(session.squadId));
  }
  if (hits.length === 1) return { sessionId: hits[0].id, squadIds };
  if (hits.length === 0) return { error: "No session matches that date and start time." };
  return { error: "More than one session matches that date and start time. The prep is waiting in the inbox." };
}
