import { redirect } from "next/navigation";
import { roleMayOpen } from "@/lib/access";
import { loadViewer } from "@/lib/company";
import { lootExportCsv, lootExportJson, lootExportRowFromRecord, type LootExportRow } from "@/lib/session-loot";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!roleMayOpen(viewer.role, "/dm/loot")) redirect("/");
  const supabase = await createClient();
  if (!supabase) {
    return new Response("Session loot could not be loaded.", { status: 503 });
  }

  const format = new URL(request.url).searchParams.get("format") === "json" ? "json" : "csv";
  const batches = await supabase
    .from("loot_batches")
    .select("id, session_slug, session_date, title, status")
    .eq("status", "approved")
    .order("session_date", { ascending: true });
  if (batches.error) {
    return new Response("Session loot is not set up yet.", { status: 503 });
  }
  const lines = await supabase.from("loot_lines").select("*").eq("status", "applied").order("line_key");
  if (lines.error) {
    return new Response("Session loot lines could not be loaded.", { status: 503 });
  }
  const people = (await supabase.from("characters").select("id, name")).data ?? [];
  const squads = (await supabase.from("squads").select("id, name")).data ?? [];
  const characterNames = new Map(people.map((person) => [String(person.id), String(person.name)]));
  const squadNames = new Map(squads.map((squad) => [String(squad.id), String(squad.name)]));
  const batchById = new Map((batches.data ?? []).map((batch) => [String(batch.id), batch as Record<string, unknown>]));

  const rows: LootExportRow[] = [];
  for (const line of lines.data ?? []) {
    const batch = batchById.get(String(line.batch_id));
    if (!batch) continue;
    const ownerType = String(line.owner_type);
    const ownerName =
      ownerType === "character"
        ? (characterNames.get(String(line.character_id)) ?? "")
        : ownerType === "squad"
          ? (squadNames.get(String(line.squad_id)) ?? "")
          : ownerType === "company"
            ? "Company"
            : "";
    rows.push(
      lootExportRowFromRecord({
        line: line as Record<string, unknown>,
        batch,
        ownerName,
      }),
    );
  }

  if (format === "json") {
    return new Response(lootExportJson(rows), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="emc-session-loot.json"',
        "Cache-Control": "no-store",
      },
    });
  }
  return new Response(lootExportCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="emc-session-loot.csv"',
      "Cache-Control": "no-store",
    },
  });
}
