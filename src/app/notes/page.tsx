import { redirect } from "next/navigation";
import { ResultForm } from "@/components/result-form";
import { Notice, Page, Panel } from "@/components/ui";
import { saveStaffNote } from "@/lib/actions/campaign";
import { loadViewer, setupMessage } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";
import { isStaff } from "@/lib/types";
import { formatCompanyInstant } from "@/lib/rules/dates";

export default async function NotesPage({
  searchParams,
}: {
  searchParams?: Promise<{ squad?: string }>;
}) {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!isStaff(viewer.role)) redirect("/");
  const setup = setupMessage(viewer);
  const params = searchParams ? await searchParams : {};
  const supabase = await createClient();
  const staff = isStaff(viewer.role);
  const notes =
    supabase && staff
      ? (
          await supabase
            .from("dm_notes")
            .select("id, body, created_at, session_id, character_id, squad_id")
            .order("created_at", { ascending: false })
            .limit(40)
        ).data
      : [];
  const sessions =
    supabase && staff && viewer.guildId
      ? (await supabase.from("sessions").select("id, title").eq("guild_id", viewer.guildId)).data
      : [];
  const people =
    supabase && staff && viewer.guildId
      ? (await supabase.from("characters").select("id, name").eq("guild_id", viewer.guildId).is("archived_at", null)).data
      : [];
  const squads =
    supabase && staff && viewer.guildId
      ? (await supabase.from("squads").select("id, name").eq("guild_id", viewer.guildId)).data
      : [];
  const squadFilter = typeof params.squad === "string" ? params.squad : "";
  const sessionName = new Map((sessions ?? []).map((session) => [session.id, session.title]));
  const personName = new Map((people ?? []).map((person) => [person.id, person.name]));
  const squadName = new Map((squads ?? []).map((squad) => [squad.id, squad.name]));
  const visibleNotes = (notes ?? []).filter((note) => !squadFilter || note.squad_id === squadFilter);

  return (
    <Page title="Notes" lede="Players do not see these notes. They stay with staff.">
      {setup ? <Notice>{setup}</Notice> : null}
      {staff ? (
        <>
          <Panel title="Write">
            <ResultForm action={saveStaffNote} submit="Save note">
              <textarea name="body" required placeholder="Note" />
              <select name="session_id" defaultValue="">
                <option value="">No session</option>
                {(sessions ?? []).map((session) => (
                  <option key={session.id} value={session.id}>
                    {session.title}
                  </option>
                ))}
              </select>
              <select name="character_id" defaultValue="">
                <option value="">No player</option>
                {(people ?? []).map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                  </option>
                ))}
              </select>
              <select name="squad_id" defaultValue="">
                <option value="">No squad</option>
                {(squads ?? []).map((squad) => (
                  <option key={squad.id} value={squad.id}>
                    {squad.name}
                  </option>
                ))}
              </select>
            </ResultForm>
            <p className="text-sm text-mute">Pick a session, a player, or a squad. At least one.</p>
          </Panel>
          <Panel title="Book">
            <form method="get" action="/notes" className="flex flex-col gap-2">
              <label>
                Squad
                <select name="squad" defaultValue={squadFilter}>
                  <option value="">All squads</option>
                  {(squads ?? []).map((squad) => (
                    <option key={squad.id} value={squad.id}>
                      {squad.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="secondary" type="submit">
                Filter
              </button>
            </form>
            {visibleNotes.length === 0 ? <p className="text-mute">No notes yet.</p> : null}
            <ul className="flex flex-col gap-2">
              {visibleNotes.map((note) => (
                <li key={note.id}>
                  <p>{note.body}</p>
                  <p className="text-mute">{formatCompanyInstant(String(note.created_at))}</p>
                  <p className="text-mute">
                    {[
                      note.session_id ? sessionName.get(note.session_id) ?? "Session" : null,
                      note.character_id ? personName.get(note.character_id) ?? "Recruit" : null,
                      note.squad_id ? squadName.get(note.squad_id) ?? "Squad" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Unlinked"}
                  </p>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      ) : null}
    </Page>
  );
}
