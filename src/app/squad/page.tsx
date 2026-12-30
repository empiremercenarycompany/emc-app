import { EmptyState } from "@/components/empty-state";
import { GroupGoalForm } from "@/components/group-goal-form";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { ResultForm } from "@/components/result-form";
import { Notice, Page, Panel } from "@/components/ui";
import { assignSquad, createSquad, postChallenge } from "@/lib/actions/staff";
import { loadViewer, setupMessage } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";
import { SaturdayCard } from "@/components/saturday-card";
import { SATURDAY_TABLE_COPY } from "@/content/saturday-tables";
import { nextPostedSession } from "@/lib/rules/table-sessions";

function settingsError(settings: unknown): boolean {
  return settings == null;
}

export default async function SquadPage() {
  const viewer = await loadViewer();
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  const squads =
    supabase && viewer.guildId
      ? (await supabase.from("squads").select("id, name, max_size, timeslot_id, starts_on").eq("guild_id", viewer.guildId)).data
      : [];
  const people =
    supabase && viewer.guildId
      ? (await supabase.from("characters").select("id, name, rank, squad_id").eq("guild_id", viewer.guildId).is("archived_at", null)).data
      : [];
  const shared =
    supabase && viewer.character?.squad_id
      ? (
          await supabase
            .from("lifting_sessions")
            .select("id, date, points_awarded, character_id, lifting_sets(reps, weight, is_pr, exercises(name))")
            .eq("share_with_squad", true)
            .order("date", { ascending: false })
            .limit(12)
        ).data
      : [];
  const sessions =
    supabase && viewer.guildId
      ? (await supabase.from("sessions").select("id, session_date, squad_id, off_week").eq("guild_id", viewer.guildId)).data
      : [];
  const cap = viewer.config?.squad_max_size ?? 6;
  const canLead = viewer.role === "dm" || viewer.role === "admin";
  const ownSquadId = viewer.character?.squad_id ?? null;
  const orderedSquads = [...(squads ?? [])].sort((a, b) => {
    if (a.id === ownSquadId) return -1;
    if (b.id === ownSquadId) return 1;
    return a.name.localeCompare(b.name);
  });
  const nameById = new Map((people ?? []).map((person) => [person.id, person.name]));
  const ownSquad = (squads ?? []).find((squad) => squad.id === ownSquadId) ?? null;
  const posted = nextPostedSession(sessions ?? [], viewer.today ?? "", ownSquadId);
  const slotId = String(ownSquad?.timeslot_id ?? "");
  const slotLabel =
    slotId === "morning" || slotId === "afternoon" || slotId === "evening" ? SATURDAY_TABLE_COPY.timeHead[slotId] : null;
  const mates = (people ?? []).filter((person) => person.squad_id === ownSquadId).map((person) => person.name);
  const settings = supabase ? (await supabase.from("inventory_settings").select("player_holdings_visible, player_split_visible, split_personal, split_squad, split_company").eq("id", 1).maybeSingle()).data : null;
  const showHoldings = settings?.player_holdings_visible !== false && Boolean(supabase) && !settingsError(settings);
  const squadCoins =
    showHoldings && ownSquadId
      ? (await supabase!.from("coin_transactions").select("gp, sp, cp").eq("purse", "squad").eq("squad_id", ownSquadId)).data
      : [];
  const companyCoins = showHoldings ? (await supabase!.from("coin_transactions").select("gp, sp, cp").eq("purse", "company")).data : [];
  const squadGold = (squadCoins ?? []).reduce((sum, row) => sum + Number(row.gp ?? 0), 0);
  const companyGold = (companyCoins ?? []).reduce((sum, row) => sum + Number(row.gp ?? 0), 0);

  return (
    <Page tour="squad" title="Squad" lede="Squads of up to six per squad.">
      {setup ? <Notice>{setup}</Notice> : null}
      {!viewer.userId ? <SignInPrompt /> : null}
      {viewer.character ? (
        <SaturdayCard
          card={{
            squadName: ownSquad?.name?.trim() || "No squad yet",
            nextDate: posted?.session_date ? String(posted.session_date).slice(0, 10) : ownSquad?.starts_on ? String(ownSquad.starts_on).slice(0, 10) : null,
            slotLabel,
            location: viewer.config?.location_address ?? "1539 E Piper St, Idaho Falls, ID 83401",
            mates,
            sessionId: posted?.id ? String(posted.id) : null,
            today: viewer.today,
          }}
        />
      ) : null}
      {showHoldings ? (
        <Panel title="Holdings">
          <p className="text-mute">Read-only squad and Company holdings.</p>
          <p>Squad purse · Gold {squadGold}</p>
          <p>Company purse · Gold {companyGold}</p>
          {settings?.player_split_visible ? (
            <p>
              Split {settings.split_personal} / {settings.split_squad} / {settings.split_company}
            </p>
          ) : null}
        </Panel>
      ) : null}
      {orderedSquads.map((squad) => {
        const members = (people ?? []).filter((person) => person.squad_id === squad.id);
        return (
          <Panel key={squad.id} title={squad.name}>
            <p className="text-mute">
              {members.length} / {Math.min(squad.max_size, cap)}
            </p>
            <ul>
              {members.map((member) => (
                <li key={member.id}>
                  {member.name} · {member.rank}
                </li>
              ))}
            </ul>
          </Panel>
        );
      })}
      {orderedSquads.length === 0 ? (
        <EmptyState title="No squads yet.">
          <p>Your squad is set by the session time you choose.</p>
        </EmptyState>
      ) : null}
      {canLead ? (
        <Panel title="Lead">
          <ResultForm action={createSquad} submit="Create squad">
            <input name="name" required placeholder="Squad name" />
            <input name="max" inputMode="numeric" placeholder={`Max, or blank for ${cap}`} />
          </ResultForm>
          <ResultForm action={assignSquad} submit="Assign">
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
            <select name="squad_id" defaultValue="">
              <option value="">Unassigned</option>
              {(squads ?? []).map((squad) => (
                <option key={squad.id} value={squad.id}>
                  {squad.name}
                </option>
              ))}
            </select>
          </ResultForm>
          <GroupGoalForm
            key="group-goal"
            squads={(squads ?? []).map((squad) => ({ id: squad.id, name: squad.name }))}
            action={postChallenge}
          />
          <p className="text-sm text-mute">Group goals are barracks missions. Progress does not change attributes.</p>
        </Panel>
      ) : null}
      <Panel title="Shared lifts">
        {(shared ?? []).length === 0 ? <p className="text-mute">No shared sessions.</p> : null}
        {(shared ?? []).map((session) => (
          <article key={session.id}>
            <p>
              {nameById.get(session.character_id) ?? "Squadmate"} · {session.date} · {session.points_awarded > 0 ? "counted toward the work" : "saved"}
            </p>
            <ul>
              {(session.lifting_sets ?? []).map(
                (set: { reps: number | null; weight: number | null; is_pr: boolean; exercises: { name: string } | { name: string }[] | null }, index: number) => {
                  const exercise = Array.isArray(set.exercises) ? set.exercises[0] : set.exercises;
                  return (
                    <li key={`${session.id}-${index}`}>
                      {exercise?.name ?? "Exercise"} · {set.reps ?? "0"} x {set.weight ?? "bodyweight"}
                      {set.is_pr ? " · PR" : ""}
                    </li>
                  );
                },
              )}
            </ul>
          </article>
        ))}
      </Panel>
    </Page>
  );
}
