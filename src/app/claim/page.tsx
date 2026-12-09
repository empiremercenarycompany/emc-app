import Link from "next/link";
import { redirect } from "next/navigation";
import { ClaimForm } from "@/components/claim-form";
import { Notice, Page } from "@/components/ui";
import { loadViewer, setupMessage } from "@/lib/company";
import { CLAIM_INTRO, CLAIM_TITLE } from "@/lib/rules/character-claims";

export const dynamic = "force-dynamic";

export default async function ClaimPage() {
  const viewer = await loadViewer();
  if (!viewer.userId) redirect("/sign-in?next=/claim");
  const setup = setupMessage(viewer);
  return (
    <Page title={CLAIM_TITLE} lede={CLAIM_INTRO}>
      {setup ? <Notice>{setup}</Notice> : null}
      <ClaimForm />
      <p>
        <Link href="/profile">Profile</Link>
      </p>
    </Page>
  );
}
