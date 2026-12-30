import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { GoalsNav } from "@/components/goals-nav";
import { MissionEditor } from "@/components/mission-editor";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { ResultForm } from "@/components/result-form";
import { Notice, Page, Panel } from "@/components/ui";
import { markAttendance } from "@/lib/actions/activity";
import { logObjective } from "@/lib/actions/activity";
import { correctAttendance } from "@/lib/actions/campaign";
import { createSession } from "@/lib/actions/staff";
import { loadViewer, setupMessage } from "@/lib/company";
import { embeddedTitle, postedSessionLine } from "@/lib/rules/adventures";
import { sessionStartLabel } from "@/lib/rules/session-time";
import { attendanceOpen } from "@/lib/rules/table-sessions";
import { createClient } from "@/lib/supabase/server";
import { automaticProgressCopy, filterMissionsForSquad, MANUAL_PROGRESS_GUARD } from "@/lib/rules/missions";
import { canAddMissionProgress, missionGroup, missionTypeLabel } from "@/lib/rules/mission-copy";
import { isStaff } from "@/lib/types";

export default async function MissionsPage() {
  const viewer = await loadViewer();
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  const sessionsQuery = () => {
    if (!supabase || !viewer.guildId) return Promise.resolve([]);
    let query = supabase
      .from("sessions")
      .select("id, title, session_date, scheduled_at, squad_id, squads(timeslot_id), adventures(title)")
      .eq("guild_id", viewer.guildId);
    if (!isStaff(viewer.role)) {
      const squadId = viewer.character?.squad_id;
      query = squadId ? query.or(`squad_id.eq.${squadId},squad_id.is.null`) : query.is("squad_id", null);
      if (viewer.today) query = query.gte("session_date", viewer.today);
      query = query.order("session_date", { ascending: true });
    } else {
      if (viewer.today) query = query.gte("session_date", viewer.today);
      query = query.order("session_date", { ascending: true });
    }
    return query.limit(16).then((result) => result.data);
  };
  const [missionRows, sessions, squads, people, mappingRows] = await Promise.all([
    supabase && viewer.guildId
      ? supabase
          .from("missions")
          .select("id, squad_id, title, description, type, status, start_date, end_date, objectives(id, title, current_value, target_value, unit)")
          .eq("guild_id", viewer.guildId)
          .eq("status", "active")
          .then((result) => result.data)
      : Promise.resolve([]),
    sessionsQuery(),
    supabase && viewer.guildId && isStaff(viewer.role)
      ? supabase.from("squads").select("id, name").eq("guild_id", viewer.guildId).then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.guildId && viewer.role === "dm"
      ? supabase
          .from("characters")
          .select("id, name")
          .eq("guild_id", viewer.guildId)
          .is("archived_at", null)
          .then((result) => result.data)
      : Promise.resolve([]),
    supabase && viewer.guildId
      ? supabase
          .from("mission_progress_mappings")
          .select("objective_id, source_type")
          .then((result) => (result.error ? [] : (result.data ?? [])))
      : Promise.resolve([]),
  ]);
  const mappedObjectives = new Map(
    (mappingRows ?? []).map((row: { objective_id: string; source_type: string }) => [row.objective_id, row.source_type]),
  );
  const missions = filterMissionsForSquad(missionRows ?? [], {
    staff: isStaff(viewer.role),
    playerSquadId: viewer.character?.squad_id ?? null,
  });
  const grouped = {
    squad: missions.filter((mission) => missionGroup({ missionSquadId: mission.squad_id, playerSquadId: viewer.character?.squad_id }) === "squad"),
    company: missions.filter((mission) => missionGroup({ missionSquadId: mission.squad_id, playerSquadId: viewer.character?.squad_id }) === "company"),
    other: missions.filter((mission) => missionGroup({ missionSquadId: mission.squad_id, playerSquadId: viewer.character?.squad_id }) === "other"),
  };

  return (
    <Page tour="missions" title="Missions" lede="Contracts, barracks challenges, and table check-in." leading={<GoalsNav />}>
      {setup ? <Notice>{setup}</Notice> : null}
      {!viewer.userId ? <SignInPrompt /> : null}
      {missions.length === 0 ? (
        <EmptyState
          title="No active missions."
          action={
            <Link className="button" href="/schedule">
              See the schedule
            </Link>
          }
        >
          <p>A posted contract shows up here.</p>
        </EmptyState>
      ) : null}
      {(
        [
          ["Your squad", grouped.squad],
          ["Whole company", grouped.company],
          ["Other squads", grouped.other],
        ] as const
      ).map(([heading, rows]) =>
        rows.length === 0 ? null : (
          <section key={heading} className="span-all">
            <h2>{heading}</h2>
            {rows.map((mission) => (
        <Panel key={mission.id} title={mission.title}>
          <p className="text-mute">{missionTypeLabel(mission.type)}</p>
          {mission.end_date ? <p className="text-mute">Due {String(mission.end_date).slice(0, 10)}</p> : null}
          {mission.description ? <p>{mission.description}</p> : null}
          {isStaff(viewer.role) ? (
            <MissionEditor
              mission={{
                id: mission.id,
                title: mission.title,
                description: mission.description,
                squadId: mission.squad_id,
                objectiveId: mission.objectives?.[0]?.id ?? null,
                objectiveTitle: mission.objectives?.[0]?.title ?? "",
                target: mission.objectives?.[0]?.target_value != null ? String(mission.objectives[0].target_value) : "",
                unit: mission.objectives?.[0]?.unit ?? "",
              }}
              squads={(squads ?? []).map((squad) => ({ id: squad.id, name: squad.name }))}
            />
          ) : null}
          {(mission.objectives ?? []).map(
            (objective: { id: string; title: string; current_value: number; target_value: number | null; unit: string | null }) => (
              <div key={objective.id}>
                <p>
                  {objective.title}: {objective.current_value}
                  {objective.target_value != null ? ` / ${objective.target_value}` : ""} {objective.unit ?? ""}
                </p>
                {objective.target_value ? (
                  <progress max={objective.target_value} value={Math.min(objective.current_value, objective.target_value)} />
                ) : null}
                <p className="text-mute">Pass if the target is met by the due date. Fail if it is not.</p>
                {mappedObjectives.has(objective.id) ? (
                  <p className="text-mute">{automaticProgressCopy(mappedObjectives.get(objective.id))}</p>
                ) : viewer.character &&
                canAddMissionProgress({
                  staff: isStaff(viewer.role),
                  missionSquadId: mission.squad_id,
                  playerSquadId: viewer.character.squad_id,
                }) ? (
                  <ResultForm action={logObjective} submit="Add progress" confirmStep>
                    <input type="hidden" name="objective_id" value={objective.id} />
                    <p className="text-sm text-mute">{MANUAL_PROGRESS_GUARD}</p>
                    <label>
                      Amount
                      <input name="amount" inputMode="numeric" defaultValue="1" aria-label="Amount" />
                    </label>
                    <label>
                      Note
                      <input name="note" aria-label="Note" />
                    </label>
                  </ResultForm>
                ) : viewer.character ? (
                  <p className="text-mute">Add progress is for your squad and the whole company.</p>
                ) : null}
              </div>
            ),
          )}
        </Panel>
            ))}
          </section>
        ),
      )}
      <Panel title="Table">
        {(sessions ?? []).map((session) => (
          <div key={session.id}>
            <p>
              {postedSessionLine({
                title: session.title,
                adventureTitle: embeddedTitle(
                  session.adventures as { title?: string | null } | { title?: string | null }[] | null,
                ),
                sessionDate: session.session_date,
                startLabel: sessionStartLabel({
                  scheduledAt: session.scheduled_at,
                  timeslotId: squadTimeslotId(session.squads),
                }),
              })}
            </p>
            {viewer.character && attendanceOpen(session.session_date, viewer.today) ? (
              <ResultForm action={markAttendance} submit="I'm here">
                <input type="hidden" name="session_id" value={session.id} />
                <p className="text-sm">Tap when you sit down. Your coach confirms.</p>
              </ResultForm>
            ) : null}
          </div>
        ))}
        {viewer.role === "dm" ? (
          <ResultForm action={createSession} submit="Add a table">
            <input name="title" required placeholder="Title" />
            <input type="date" name="session_date" required />
            <textarea name="notes" placeholder="Note the table can read" />
          </ResultForm>
        ) : null}
        <p className="text-sm text-mute">I&apos;m here is for the day you sit down. The Friday check-in is the only check-in.</p>
        {viewer.role === "dm" ? (
          <ResultForm action={correctAttendance} submit="Correct attendance" secondary>
            <select name="session_id" required defaultValue="">
              <option value="" disabled>
                Session
              </option>
              {(sessions ?? []).map((session) => (
                <option key={session.id} value={session.id}>
                  {session.title}
                </option>
              ))}
            </select>
            <select name="character_id" required defaultValue="">
              <option value="" disabled>
                Character
              </option>
              {(people ?? []).map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            <select name="present" defaultValue="true">
              <option value="true">Present</option>
              <option value="false">Absent</option>
            </select>
            <select name="loot_share" defaultValue="true">
              <option value="true">Reward flag on</option>
              <option value="false">Reward flag off</option>
            </select>
          </ResultForm>
        ) : null}
      </Panel>
    </Page>
  );
}

function squadTimeslotId(value: unknown): string | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const id = (row as { timeslot_id?: unknown }).timeslot_id;
  return typeof id === "string" && id.trim() ? id.trim() : null;
}
