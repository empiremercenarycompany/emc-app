"use client";

import { useMemo, useState } from "react";

export function MusterFilters({
  sessions,
  squads,
  sessionId,
  squadId,
}: {
  sessions: { id: string; label: string; squadId: string | null }[];
  squads: { id: string; name: string }[];
  sessionId: string;
  squadId: string;
}) {
  const sessionSquad = useMemo(() => {
    const map = new Map(sessions.map((session) => [session.id, session.squadId]));
    return map;
  }, [sessions]);
  const [session, setSession] = useState(sessionId);
  const [squad, setSquad] = useState(squadId);
  const [picked, setPicked] = useState("");

  return (
    <form method="get" action="/muster" className="flex flex-col gap-3" id="muster-filters">
      <input type="hidden" name="picked" value={picked} />
      <label>
        Session
        <select
          name="session_id"
          value={session}
          onChange={(event) => {
            const next = event.target.value;
            setSession(next);
            setPicked("session");
            const nextSquad = sessionSquad.get(next);
            if (nextSquad) setSquad(nextSquad);
          }}
        >
          <option value="">Choose a session</option>
          {sessions.map((row) => (
            <option key={row.id} value={row.id}>
              {row.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Squad
        <select
          name="squad_id"
          value={squad}
          onChange={(event) => {
            const next = event.target.value;
            setSquad(next);
            setPicked("squad");
            const currentSquad = session ? sessionSquad.get(session) : null;
            if (currentSquad && next && currentSquad !== next) setSession("");
          }}
        >
          <option value="">Choose a squad</option>
          {squads.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </select>
      </label>
      <button className="secondary" type="submit">
        Show this table
      </button>
    </form>
  );
}
