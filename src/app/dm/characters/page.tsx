import Link from "next/link";
import { redirect } from "next/navigation";
import { OfficerSheets } from "@/components/officer-sheets";
import { Notice } from "@/components/ui";
import { roleMayOpen } from "@/lib/access";
import { dbError } from "@/lib/action-client";
import { loadViewer, setupMessage } from "@/lib/company";
import { OFFICER_SHEETS_INTRO, OFFICER_SHEETS_TITLE, parseClaimableCharacters } from "@/lib/rules/character-claims";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function OfficerSheetsPage() {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in");
  if (!roleMayOpen(viewer.role, "/dm/characters")) redirect("/");
  const setup = setupMessage(viewer);
  if (setup) {
    return (
      <main id="main" className="page-pad dm-shell">
        <h1 className="mt-4 text-4xl">{OFFICER_SHEETS_TITLE}</h1>
        <Notice>{setup}</Notice>
      </main>
    );
  }
  const supabase = await createClient();
  if (!supabase || !viewer.guildId) {
    return (
      <main id="main" className="page-pad dm-shell">
        <h1 className="mt-4 text-4xl">{OFFICER_SHEETS_TITLE}</h1>
        <p className="mt-2">Join the company first.</p>
      </main>
    );
  }
  const listed = await supabase.rpc("dm_list_claimable_characters");
  const failure = dbError(listed.error);
  const rows = failure ? [] : parseClaimableCharacters(listed.data);
  return (
    <main id="main" className="page-pad dm-shell">
      <h1 className="mt-4 text-4xl">{OFFICER_SHEETS_TITLE}</h1>
      <p className="mt-2">{OFFICER_SHEETS_INTRO}</p>
      <p className="mt-2">
        <Link href="/dm">Table</Link>
      </p>
      {failure ? <Notice>{failure}</Notice> : <OfficerSheets rows={rows} />}
    </main>
  );
}
