import Link from "next/link";
import { redirect } from "next/navigation";
import { FinalizeAllForm } from "@/components/finalize-all-form";
import { ResultForm } from "@/components/result-form";
import { Notice, Page, Panel } from "@/components/ui";
import { approveNpc, returnNpc } from "@/lib/actions/npcs";
import { approveSquadMuster, enrollCohort, finalizeSquadStats, finalizeStats, markShoutedOut, recordMuster, sealPlayer, sealSquad } from "@/lib/actions/muster";
import { loadViewer, setupMessage } from "@/lib/company";
import { embeddedTitle, postedSessionLine } from "@/lib/rules/adventures";
import { GOAL_REWARD_READY } from "@/lib/rules/level-four";
import { createClient } from "@/lib/supabase/server";
import { FIRST_COHORT_HELP, isFirstTimeRecruit } from "@/lib/rules/first-cohort";
import { chosenSessionId } from "@/lib/dm/model";
import { currentWeekEnd, currentWeekStart } from "@/lib/rules/dates";
import { ConfirmAction } from "@/components/confirm-action";
import { MusterFilters } from "@/components/muster-filters";
import { musterActiveSession, musterActiveSquad } from "@/lib/muster-pick";
import { isStaff } from "@/lib/types";

const ABILITY: Record<string, string> = {
  strength: "Strength",
  dexterity: "Dexterity",
  constitution: "Constitution",
  intelligence: "Intelligence",
  wisdom: "Wisdom",
  charisma: "Charisma",
};

function sessionLabel(session: {
  title: string;
  session_date: string | null;
  adventures?: { title?: string | null } | { title?: string | null }[] | null;
}): string {
  return postedSessionLine({
    title: session.title,
    adventureTitle: embeddedTitle(session.adventures),
    sessionDate: session.session_date,
  });
}

const BANK: Record<string, string> = {
  physical: "workouts",
  constitution: "nutrition and sleep",
  mental: "mental goals",
  social: "social goals",
  free: "attendance",
};

export default async function MusterPage({
  searchParams,
}: {
  searchParams?: Promise<{ session_id?: string; squad_id?: string; picked?: string }>;
}) {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!isStaff(viewer.role)) redirect("/");
  const setup = setupMessage(viewer);
  const params = searchParams ? await searchParams : {};
  const supabase = await createClient();
  const sessions =
    supabase && viewer.guildId && isStaff(viewer.role)
      ? (
          await supabase
            .from("sessions")
            .select("id, title, session_date, squad_id, adventures(title)")
            .eq("guild_id", viewer.guildId)
            .order("session_date", { ascending: true })
        ).data
      : [];
  const squads =
    supabase && viewer.guildId && isStaff(viewer.role)
      ? (await supabase.from("squads").select("id, name").eq("guild_id", viewer.guildId).order("name")).data
      : [];
  const people =
    supabase && viewer.guildId && isStaff(viewer.role)
      ? (
          await supabase
            .from("characters")
            .select("id, name, class, level, inducted_at, user_id, squad_id")
            .eq("guild_id", viewer.guildId)
            .is("archived_at", null)
            .order("name")
        ).data
      : [];
  const profileRows =
    supabase && (people ?? []).length > 0
      ? (
          await supabase
            .from("profiles")
            .select("id, email")
            .in(
              "id",
              (people ?? []).map((person) => person.user_id),
            )
        ).data
      : [];
  const emailByUser = new Map((profileRows ?? []).map((row) => [row.id, row.email ?? ""]));
  const firstTimeRecruits = (people ?? []).filter((person) =>
    isFirstTimeRecruit({
      level: person.level,
      className: person.class,
      inductedAt: person.inducted_at,
      email: emailByUser.get(person.user_id) ?? null,
    }),
  );
  const establishedPlayers = (people ?? []).filter(
    (person) => person.class || person.inducted_at || (person.level ?? 1) > 1,
  );
  const npcQueue =
    supabase && isStaff(viewer.role)
      ? (
          await supabase
            .from("character_npcs")
            .select("id, name, relationship, likeness, status, review_note, character_id")
            .in("status", ["pending", "draft", "approved"])
            .order("updated_at", { ascending: false })
        ).data
      : [];
  const waiting =
    supabase && isStaff(viewer.role)
      ? (
          await supabase
            .from("build_placements")
            .select("character_id, ability, pool, remaining")
            .eq("status", "provisional")
            .gt("remaining", 0)
        ).data
      : [];
  const readyRewards =
    supabase && isStaff(viewer.role)
      ? (
          await supabase
            .from("goal_rewards")
            .select("id, character_id, goals(title)")
            .eq("status", "ready")
        ).data
      : [];
  const rewardTitles = (characterId: string) =>
    (readyRewards ?? [])
      .filter((reward) => reward.character_id === characterId)
      .map((reward) => {
        const goal = Array.isArray(reward.goals) ? reward.goals[0] : reward.goals;
        return goal?.title ?? "Step";
      });

  const summary = supabase ? await supabase.rpc("pending_approvals_summary") : { data: null, error: null };
  const sessionChoices = (sessions ?? []).map((session) => ({
    id: session.id,
    sessionDate: session.session_date ? String(session.session_date).slice(0, 10) : null,
  }));
  const sessionParam = typeof params.session_id === "string" ? params.session_id : undefined;
  const pickedSessionId =
    sessionParam === ""
      ? ""
      : chosenSessionId(sessionChoices, sessionParam, viewer.today) ?? "";
  const selectedSession = (sessions ?? []).find((session) => session.id === pickedSessionId) ?? null;
  const requestedSquad =
    params.squad_id && (squads ?? []).some((squad) => squad.id === params.squad_id) ? params.squad_id : null;
  const sessionSquad =
    selectedSession?.squad_id && (squads ?? []).some((squad) => squad.id === selectedSession.squad_id)
      ? selectedSession.squad_id
      : null;
  const squadId = musterActiveSquad({
    picked: params.picked,
    requestedSquad,
    sessionSquad,
    fallback: viewer.character?.squad_id ?? (squads ?? [])[0]?.id ?? "",
  });
  const sessionId = musterActiveSession({
    sessionId: pickedSessionId,
    sessionSquad,
    squadId,
    sessionParam,
  });
  const squadName = (squads ?? []).find((squad) => squad.id === squadId)?.name ?? "Squad";
  const roster = supabase && squadId ? await supabase.rpc("muster_roster", { p_squad_id: squadId }) : { data: null, error: null };
  const rows = Array.isArray(roster.data) ? roster.data : [];
  const summaryRows = Array.isArray(summary.data) ? summary.data : [];
  const noGoal = rows.filter((row) => Number(row.goals_set ?? 0) === 0).length;
  const unfiled = rows.filter((row) => !row.checkin_filed).length;
  const squadPeople = (people ?? []).filter((person) => !squadId || person.squad_id === squadId);
  const enrolledRows =
    supabase
      ? (await supabase.from("cohort_members").select("character_id").eq("cohort_id", "c0c0c0c0-c0c0-40c0-80c0-c0c0c0c0c0c1")).data
      : [];
  const enrolledIds = new Set((enrolledRows ?? []).map((row) => String(row.character_id)));
  const waitingRecruits = firstTimeRecruits.filter((person) => !enrolledIds.has(person.id));
  const enrolledRecruits = firstTimeRecruits.filter((person) => enrolledIds.has(person.id));
  const weekStart = currentWeekStart(viewer.today);
  const weekEnd = currentWeekEnd(viewer.today);
  const finishedGoals =
    supabase && squadPeople.length
      ? (
          await supabase
            .from("goals")
            .select("id, title, character_id, completed_at")
            .in(
              "character_id",
              squadPeople.map((person) => person.id),
            )
            .gte("completed_at", `${weekStart}T00:00:00Z`)
            .lte("completed_at", `${weekEnd}T23:59:59Z`)
        ).data
      : [];
  const loadErrors = [
    summary && "error" in summary ? summary.error : null,
    roster && "error" in roster ? roster.error : null,
  ]
    .map((error) => (error && typeof error === "object" && "message" in error ? String(error.message) : null))
    .filter(Boolean);

  return (
    <Page title="Table Muster" lede="In-person check-in before the episode. Confirm the week, then seal Growth.">
      {setup ? <Notice>{setup}</Notice> : null}
      {loadErrors.length > 0 ? <Notice>{loadErrors.join(" ")}</Notice> : null}
      <Panel title="Session and squad">
        <MusterFilters
          sessionId={sessionId}
          squadId={squadId}
          sessions={(sessions ?? []).map((session) => ({
            id: session.id,
            label: sessionLabel(session),
            squadId: session.squad_id ?? null,
          }))}
          squads={(squads ?? []).map((squad) => ({ id: squad.id, name: squad.name }))}
        />
      </Panel>
      <Panel title="Week at a glance">
        {summaryRows.map((row) => (
          <p key={String(row.squad_id ?? row.squad_name)}>
            {String(row.squad_name)}: {Number(row.waiting ?? 0)} waiting ({Number(row.workouts ?? 0)} workouts, {Number(row.goals ?? 0)} goals). Oldest: {Number(row.oldest_days ?? 0)} days.
          </p>
        ))}
        <p>{noGoal} players have no goal yet</p>
        <p>{unfiled} did not file this week</p>
        <p>Goals finished this week: read them aloud</p>
        {(finishedGoals ?? []).length === 0 ? <p className="text-mute">No goals finished this week.</p> : null}
        <ul>
          {(finishedGoals ?? []).map((goal) => (
            <li key={goal.id}>
              {squadPeople.find((person) => person.id === goal.character_id)?.name ?? "Recruit"} · {goal.title}
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Seal">
        <p>{squadName}</p>
        {rows.map((row) => {
          const empty = Number(row.waiting_growth ?? 0) === 0 && Number(row.workouts ?? 0) + Number(row.goals ?? 0) + Number(row.attendance ?? 0) === 0;
          return (
            <div key={String(row.character_id)} className={empty ? "text-mute" : undefined} aria-disabled={empty}>
              <p>
                {String(row.name)} · {Number(row.goals ?? 0)} goals, {Number(row.workouts ?? 0)} workouts, attendance {Number(row.attendance ?? 0)}
                {row.oldest_days != null ? ` · oldest ${Number(row.oldest_days)} days` : ""}
                {row.welcome_back ? " · Shieldmate's Oath: give a shout-out" : ""}
                {row.checkin_filed ? " · check-in filed" : ""}
              </p>
              {empty ? <p>Nothing waiting</p> : (
                <ResultForm action={sealPlayer} submit={`Seal all (${Number(row.waiting_growth ?? 0)})`} primary>
                  <input type="hidden" name="character_id" value={String(row.character_id)} />
                </ResultForm>
              )}
              {row.welcome_back_id ? (
                <ResultForm action={markShoutedOut} submit="Shouted out">
                  <input type="hidden" name="welcome_back_id" value={String(row.welcome_back_id)} />
                </ResultForm>
              ) : null}
            </div>
          );
        })}
        <ConfirmAction
          action={sealSquad}
          arm="Seal squad"
          confirm={`Confirm seal ${squadName}`}
          hidden={{ squad_id: squadId }}
        />
      </Panel>
      <Panel title="Cohort">
        <p>{FIRST_COHORT_HELP}</p>
        <p>Pick the first-time recruits to add. This does not add everyone who has a squad.</p>
        <p>Enrolled</p>
        {enrolledRecruits.length === 0 ? <p className="text-mute">No first-time recruits are enrolled yet.</p> : null}
        <ul>
          {enrolledRecruits.map((person) => (
            <li key={person.id}>{person.name}</li>
          ))}
        </ul>
        <p>Waiting</p>
        {waitingRecruits.length === 0 ? <p>No first-time recruits are waiting.</p> : null}
        <ResultForm action={enrollCohort} submit="Add selected first-time recruits">
          {waitingRecruits.map((person) => (
            <label key={person.id}>
              <input type="checkbox" name="character_id" value={person.id} /> {person.name}
            </label>
          ))}
        </ResultForm>
        {establishedPlayers.length > 0 ? (
          <>
            <p>Established players stay in their 2nd or 3rd cohort.</p>
            <ul>
              {establishedPlayers.map((person) => (
                <li key={person.id}>{person.name}</li>
              ))}
            </ul>
          </>
        ) : null}
      </Panel>
      <Panel title="Roster">
        <p className="text-mute">Enter the week. Only what is not already logged is added. Then approve the squad.</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <li>Name</li>
          <li>Workouts</li>
          <li>Nutrition and sleep</li>
          <li>Mental</li>
          <li>Social</li>
        </ul>
        {squadPeople.length === 0 ? <p>No roster loaded.</p> : null}
        <ul>
          {squadPeople.map((person) => {
            const titles = rewardTitles(person.id);
            return (
              <li key={person.id}>
                <p>{person.name}</p>
                {titles.map((title) => (
                  <p key={title}>
                    {GOAL_REWARD_READY} · {title}
                  </p>
                ))}
                <Link href={`/character?recruit=${person.id}`}>Open sheet</Link>
              </li>
            );
          })}
        </ul>
        {isStaff(viewer.role) ? (
          <ResultForm action={recordMuster} submit="Record muster">
            <select name="session_id" required defaultValue={sessionId}>
              <option value="" disabled>
                Session
              </option>
              {(sessions ?? []).map((session) => (
                <option key={session.id} value={session.id}>
                  {sessionLabel(session)}
                </option>
              ))}
            </select>
            <select name="squad_id" required defaultValue={squadId}>
              <option value="" disabled>
                Squad
              </option>
              {(squads ?? []).map((squad) => (
                <option key={squad.id} value={squad.id}>
                  {squad.name}
                </option>
              ))}
            </select>
            <label>
              Recruit
              <select name="character_id" required defaultValue="">
                <option value="" disabled>
                  Name
                </option>
                {squadPeople.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Workouts
              <input name="workouts" inputMode="numeric" defaultValue="0" />
            </label>
            <label>
              Nutrition and sleep
              <input name="nutrition" inputMode="numeric" defaultValue="0" />
            </label>
            <label>
              Mental
              <input name="mental" inputMode="numeric" defaultValue="0" />
            </label>
            <label>
              Social
              <input name="social" inputMode="numeric" defaultValue="0" />
            </label>
          </ResultForm>
        ) : null}
        {isStaff(viewer.role) ? (
          <ResultForm action={approveSquadMuster} submit="Approve all">
            <select name="session_id" required defaultValue={sessionId}>
              <option value="" disabled>
                Session
              </option>
              {(sessions ?? []).map((session) => (
                <option key={session.id} value={session.id}>
                  {sessionLabel(session)}
                </option>
              ))}
            </select>
            <select name="squad_id" required defaultValue={squadId}>
              <option value="" disabled>
                Squad
              </option>
              {(squads ?? []).map((squad) => (
                <option key={squad.id} value={squad.id}>
                  {squad.name}
                </option>
              ))}
            </select>
          </ResultForm>
        ) : null}
      </Panel>
      <Panel title="Finalize the Build">
        <p>Not final yet: see your DM or trainer to lock these in.</p>
        {isStaff(viewer.role) ? (
          <>
            {squadPeople.map((person) => {
              const lines = (waiting ?? []).filter((row) => row.character_id === person.id);
              return (
                <div key={person.id}>
                  <p>{person.name}</p>
                  {lines.length === 0 && rewardTitles(person.id).length === 0 ? (
                    <p className="text-mute">Nothing waiting.</p>
                  ) : null}
                  {rewardTitles(person.id).map((title) => (
                    <p key={`${person.id}-${title}`}>
                      {GOAL_REWARD_READY} · {title}
                    </p>
                  ))}
                  {lines.map((line) => (
                    <p key={`${person.id}-${line.ability}-${line.pool}`} className="text-mute">
                      {ABILITY[line.ability] ?? line.ability} · {line.remaining} · {BANK[line.pool] ?? line.pool}
                    </p>
                  ))}
                  <ResultForm action={finalizeStats} submit="Finalize stats" secondary>
                    <input type="hidden" name="character_id" value={person.id} />
                  </ResultForm>
                </div>
              );
            })}
            <FinalizeAllForm
              action={finalizeSquadStats}
              squads={(squads ?? []).map((squad) => {
                const ids = new Set(
                  (people ?? [])
                    .filter((person) => person.squad_id === squad.id && person.user_id !== viewer.userId)
                    .map((person) => person.id),
                );
                const count = (waiting ?? []).filter((row) => ids.has(row.character_id)).length;
                return { id: squad.id, name: squad.name, count };
              })}
            />
          </>
        ) : null}
      </Panel>
      <Panel title="NPC review">
        <p>A lore approver confirms a note. A DM can read it and send it back.</p>
        {isStaff(viewer.role) ? (
          <>
            {(npcQueue ?? []).length === 0 ? <p className="text-mute">No notes waiting.</p> : null}
            {(npcQueue ?? []).map((npc) => (
              <article key={npc.id} className="border border-steel p-3">
                <p>
                  {npc.name} · {npc.status}
                </p>
                <p className="text-mute">{npc.relationship}</p>
                <p>{npc.likeness}</p>
                {npc.status === "approved" ? (
                  <p className="text-mute">Approved.</p>
                ) : viewer.canApproveLore ? (
                  <ResultForm action={approveNpc} submit="Approve">
                    <input type="hidden" name="npc_id" value={npc.id} />
                  </ResultForm>
                ) : (
                  <p className="text-mute">Only a lore approver can approve.</p>
                )}
                <ResultForm action={returnNpc} submit="Send back" secondary>
                  <input type="hidden" name="npc_id" value={npc.id} />
                  <label>
                    Note
                    <textarea name="note" required />
                  </label>
                </ResultForm>
              </article>
            ))}
          </>
        ) : null}
      </Panel>
    </Page>
  );
}
