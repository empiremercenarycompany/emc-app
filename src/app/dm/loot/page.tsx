import Link from "next/link";
import { redirect } from "next/navigation";
import { LootReview, type LootBatchView } from "@/components/loot-review";
import { Notice } from "@/components/ui";
import { roleMayOpen } from "@/lib/access";
import { loadViewer, setupMessage } from "@/lib/company";
import { lootImageSrc, signedLootImageUrl } from "@/lib/loot-images";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function coinLabel(row: Record<string, unknown>): string {
  const parts = ["pp", "gp", "ep", "sp", "cp"]
    .filter((unit) => Number(row[unit] ?? 0) !== 0)
    .map((unit) => `${Number(row[unit])} ${unit}`);
  return parts.join(", ") || "0 coins";
}

export default async function LootPage() {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!roleMayOpen(viewer.role, "/dm")) redirect("/");
  const setup = setupMessage(viewer);
  const supabase = setup ? null : await createClient();
  const shell = (body: React.ReactNode) => (
    <main id="main" className="page-pad dm-shell">
      <h1 className="mt-4 text-4xl">Session loot</h1>
      <p className="mt-2">
        <Link href="/dm">Back to the table</Link>
      </p>
      {body}
    </main>
  );
  if (setup) return shell(<Notice>{setup}</Notice>);
  if (!supabase) return shell(<p className="mt-2">Join the company first.</p>);

  const batches = await supabase
    .from("loot_batches")
    .select("id, title, session_date, squad_label, source_note, status")
    .order("session_date", { ascending: true });
  if (batches.error) {
    return shell(<Notice>Session loot is not set up yet. It needs the loot review tables.</Notice>);
  }
  const lines = (await supabase.from("loot_lines").select("*").order("line_key")).data ?? [];
  const people = (await supabase.from("characters").select("id, name").is("archived_at", null).order("name")).data ?? [];
  const squads = (await supabase.from("squads").select("id, name").order("name")).data ?? [];

  const signed = new Map<string, string>();
  await Promise.all(
    lines.map(async (line) => {
      const url = await signedLootImageUrl(supabase, line.image_path ? String(line.image_path) : null);
      if (url) signed.set(String(line.id), url);
    }),
  );

  const views: LootBatchView[] = (batches.data ?? []).map((batch) => ({
    id: String(batch.id),
    title: String(batch.title),
    sessionDate: String(batch.session_date),
    squadLabel: batch.squad_label ? String(batch.squad_label) : null,
    sourceNote: batch.source_note ? String(batch.source_note) : null,
    status: String(batch.status),
    lines: lines
      .filter((line) => line.batch_id === batch.id)
      .map((line) => ({
        id: String(line.id),
        kind: String(line.kind),
        label:
          line.kind === "item"
            ? `${line.quantity} × ${line.item_name}`
            : `Coins: ${coinLabel(line as Record<string, unknown>)}`,
        ownerType: String(line.owner_type),
        characterId: line.character_id ? String(line.character_id) : null,
        squadId: line.squad_id ? String(line.squad_id) : null,
        ownerLabel: line.owner_label ? String(line.owner_label) : null,
        sourceQuote: line.source_quote ? String(line.source_quote) : null,
        sourceTime: line.source_time ? String(line.source_time) : null,
        question: line.question ? String(line.question) : null,
        awardQuote: line.award_quote ? String(line.award_quote) : null,
        awardTime: line.award_time ? String(line.award_time) : null,
        acceptanceQuote: line.acceptance_quote ? String(line.acceptance_quote) : null,
        acceptanceTime: line.acceptance_time ? String(line.acceptance_time) : null,
        imageUrl: line.image_url ? String(line.image_url) : null,
        imageSrc: lootImageSrc(line.image_url ? String(line.image_url) : null, signed.get(String(line.id))),
        dndbeyondUrl: line.dndbeyond_url ? String(line.dndbeyond_url) : null,
        dndbeyondKind: line.dndbeyond_kind ? String(line.dndbeyond_kind) : null,
        decision: String(line.decision),
        status: String(line.status),
      })),
  }));

  return shell(
    <LootReview
      batches={views}
      characters={people.map((person) => ({ id: String(person.id), name: String(person.name) }))}
      squads={squads
        .filter((squad) => !String(squad.name).startsWith("TEST"))
        .map((squad) => ({ id: String(squad.id), name: String(squad.name) }))}
    />,
  );
}
