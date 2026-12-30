import Link from "next/link";
import { redirect } from "next/navigation";
import { LiveImport } from "@/components/dm-dashboard/live-import";
import { Notice } from "@/components/ui";
import { roleMayOpen } from "@/lib/access";
import { loadViewer, setupMessage } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LivePrepPage() {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!roleMayOpen(viewer.role, "/dm/live")) redirect("/");
  const setup = setupMessage(viewer);
  const supabase = await createClient();
  if (setup || !supabase || !viewer.guildId) {
    return (
      <main id="main" className="page-pad dm-shell">
        <h1 className="mt-4 text-4xl">Live session</h1>
        <Notice>{setup ?? "Join the company first."}</Notice>
      </main>
    );
  }
  const [{ data: sessions }, { data: squads }, { data: inbox }, { data: versions }] = await Promise.all([
    supabase.from("sessions").select("id, title, session_date, squad_id").eq("guild_id", viewer.guildId).order("session_date", { ascending: false }),
    supabase.from("squads").select("id, name").eq("guild_id", viewer.guildId).order("name"),
    supabase.from("dm_dashboard_inbox").select("id, filename, error, created_at, warnings").order("created_at", { ascending: false }).limit(12),
    supabase.from("dm_dashboard_versions").select("session_id, status, filename, imported_at").eq("status", "active"),
  ]);
  const active = new Map((versions ?? []).map((row) => [row.session_id, row]));
  return (
    <main id="main" className="page-pad dm-live-shell">
      <p>
        <Link href="/dm">Table</Link>
      </p>
      <h1 className="mt-4 text-4xl">Live session</h1>
      <p className="mt-2">Locked prep can arrive on its own. Manual upload stays available. Nothing here is shown to players.</p>
      <LiveImport
        sessions={(sessions ?? []).map((session) => ({
          id: session.id,
          label: `${session.session_date ?? "No date"} · ${session.title}`,
        }))}
        squads={(squads ?? []).map((squad) => ({ id: squad.id, name: squad.name }))}
      />
      <section className="card mt-4">
        <h2>Sessions</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {(sessions ?? []).map((session) => (
            <li key={session.id}>
              <Link href={`/dm/live/${session.id}`}>{session.title}</Link>
              <span className="text-mute"> {session.session_date ?? ""} {active.get(session.id) ? "· prep ready" : "· no prep yet"}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card mt-4">
        <h2>Inbox</h2>
        {(inbox ?? []).length === 0 ? <p className="text-mute">No unmatched prep.</p> : null}
        <ul className="mt-2 flex flex-col gap-2">
          {(inbox ?? []).map((item) => (
            <li key={item.id}>
              <p>{item.filename}</p>
              <p className="text-mute">{item.error}</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
