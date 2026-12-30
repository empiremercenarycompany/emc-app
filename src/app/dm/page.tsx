import Link from "next/link";
import { redirect } from "next/navigation";
import { DmBoard } from "@/components/dm-board";
import { InventoryStaff } from "@/components/inventory-staff";
import { DEFAULT_INVENTORY_SETTINGS } from "@/lib/rules/inventory";
import { Notice } from "@/components/ui";
import { saveDmSessionNote } from "@/lib/actions/dm";
import { roleMayOpen } from "@/lib/access";
import { loadViewer, setupMessage } from "@/lib/company";
import { loadDmTable } from "@/lib/dm/load";
import { createClient } from "@/lib/supabase/server";

export default async function DmPage({
  searchParams,
}: {
  searchParams?: Promise<{ session?: string; skill?: string }>;
}) {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!roleMayOpen(viewer.role, "/dm")) redirect("/");
  const setup = setupMessage(viewer);
  if (setup) {
    return (
      <main id="main" className="page-pad dm-shell">
        <h1 className="mt-4 text-4xl">Table</h1>
        <Notice>{setup}</Notice>
      </main>
    );
  }
  const supabase = await createClient();
  if (!supabase || !viewer.guildId) {
    return (
      <main id="main" className="page-pad dm-shell">
        <h1 className="mt-4 text-4xl">Table</h1>
        <p className="mt-2">Join the company first.</p>
      </main>
    );
  }
  const params = searchParams ? await searchParams : {};
  const table = await loadDmTable(supabase, viewer.guildId, params.session, params.skill, viewer.today);
  const settingsRow = await supabase.from("inventory_settings").select("*").eq("id", 1).maybeSingle();
  const people = (await supabase.from("characters").select("id, name").eq("guild_id", viewer.guildId).is("archived_at", null)).data ?? [];
  const catalog = (await supabase.from("content_items").select("id, name").order("name")).data ?? [];
  const pending = (await supabase.from("inventory_requests").select("id, kind, character_id").eq("status", "pending")).data ?? [];
  const goals = (await supabase.from("downtime_goals").select("id, title, successes, required, character_id, status").eq("status", "open")).data ?? [];
  const names = new Map(people.map((person) => [person.id, person.name]));
  const settings = settingsRow.data
    ? {
        playerCoinEdits: settingsRow.data.player_coin_edits === true,
        playerItemAdds: settingsRow.data.player_item_adds === true,
        playerHoldingsVisible: settingsRow.data.player_holdings_visible !== false,
        playerSplitVisible: settingsRow.data.player_split_visible === true,
        splitPersonal: Number(settingsRow.data.split_personal ?? 40),
        splitSquad: Number(settingsRow.data.split_squad ?? 40),
        splitCompany: Number(settingsRow.data.split_company ?? 20),
        downtimePerSession: Number(settingsRow.data.downtime_per_session ?? 1),
        downtimePerLog: Number(settingsRow.data.downtime_per_log ?? 1),
        downtimeLogWeekCap: Number(settingsRow.data.downtime_log_week_cap ?? 2),
        downtimeMinTry: Number(settingsRow.data.downtime_min_try ?? 2),
        downtimeResolver: settingsRow.data.downtime_resolver === "player" ? ("player" as const) : ("staff" as const),
      }
    : DEFAULT_INVENTORY_SETTINGS;
  return (
    <main id="main" className="page-pad dm-shell">
      <h1 className="mt-4 text-4xl">Table</h1>
      <p className="mt-2">For the DM and admins. Players do not see this page.</p>
      <p className="mt-2">
        <Link href="/dm/live">Live session</Link>
        {" · "}
        <Link href="/dm/sirath">Sirath review queue</Link>
        {" · "}
        <Link href="/dm/signups">Sign-ups</Link>
        {" · "}
        <Link href="/dm/characters">Officer sheets</Link>
        {" · "}
        <Link href="/dm/loot">Session loot</Link>
      </p>
      <DmBoard action={saveDmSessionNote} {...table} />
      {settingsRow.error ? null : (
        <InventoryStaff
          settings={settings}
          characters={people.map((person) => ({ id: String(person.id), name: String(person.name) }))}
          catalog={catalog.map((item) => ({ id: String(item.id), name: String(item.name) }))}
          requests={pending.map((row) => ({
            id: String(row.id),
            kind: String(row.kind),
            characterName: names.get(row.character_id) ?? "Character",
          }))}
          goals={goals.map((goal) => ({
            id: String(goal.id),
            title: String(goal.title),
            successes: Number(goal.successes) || 0,
            required: Number(goal.required) || 0,
            characterName: names.get(goal.character_id) ?? "Character",
          }))}
        />
      )}
    </main>
  );
}
