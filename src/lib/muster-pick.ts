/** Squad shown on Muster. An explicit squad pick wins over the session's squad. */
export function musterActiveSquad(input: {
  picked?: string | null;
  requestedSquad: string | null;
  sessionSquad: string | null;
  fallback: string;
}): string {
  if (input.picked === "squad" && input.requestedSquad) return input.requestedSquad;
  if (input.picked === "session" && input.sessionSquad) return input.sessionSquad;
  if (input.sessionSquad && !input.requestedSquad) return input.sessionSquad;
  if (input.requestedSquad) return input.requestedSquad;
  return input.sessionSquad ?? input.fallback;
}

/** Keep a session only when it belongs to the active squad, or the session has no squad. */
export function musterActiveSession(input: {
  sessionId: string;
  sessionSquad: string | null;
  squadId: string;
  sessionParam?: string;
}): string {
  if (input.sessionParam === "") return "";
  if (input.sessionSquad && input.squadId && input.sessionSquad !== input.squadId) return "";
  return input.sessionId;
}
