import type { Metadata } from "next";
import Link from "next/link";
import { ResultForm } from "@/components/result-form";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { Notice, Page, Panel } from "@/components/ui";
import { claimWanderlustSeat, continueAsSamplePlayer, releaseWanderlustSeat } from "@/lib/wanderlust/actions";
import { WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { loadBoard } from "@/lib/wanderlust/load";
import { isUpcoming, seatsLeft, seatsLeftLine } from "@/lib/wanderlust/model";
import { formatTableWhen, isUuid } from "@/lib/wanderlust/time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: { absolute: "Table · Wanderlust" } };

export default async function WanderlustTablePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const board = await loadBoard();
  const table = isUuid(id) ? (board.tables.find((row) => row.id === id) ?? null) : null;
  if (!table) {
    return (
      <Page title={WANDERLUST_COPY.tableTitle} lede={WANDERLUST_COPY.placeholder}>
        <Panel>
          <p>{WANDERLUST_COPY.missing}</p>
          <Link href="/wanderlust">{WANDERLUST_COPY.back}</Link>
        </Panel>
      </Page>
    );
  }
  const now = new Date();
  const open = seatsLeft(table.capacity, table.claimedBy.length);
  const when = formatTableWhen(table.startsAt, table.endsAt);
  const upcoming = isUpcoming(table, now);
  const holds = Boolean(board.viewerKey && table.claimedBy.includes(board.viewerKey));
  const sampleHeld = table.claimedBy.some((key) => key.startsWith("held:"));
  const next = `/wanderlust/tables/${table.id}`;
  const canClaim = upcoming && !holds && open > 0;
  const showSignIn = canClaim && !board.viewerKey && (board.sampleAllowed || board.source === "database");
  return (
    <Page title={table.title} lede={WANDERLUST_COPY.tableLede}>
      <Notice>{WANDERLUST_COPY.placeholder}</Notice>
      {board.notice ? <Notice>{board.notice}</Notice> : null}
      <Panel>
        <p>{when.date}</p>
        <p>{when.time}</p>
        <p className="text-mute">{WANDERLUST_COPY.timeZone}</p>
        <p>{seatsLeftLine(open)}</p>
        <p>{WANDERLUST_COPY.age}</p>
        {sampleHeld ? <p className="text-mute">{WANDERLUST_COPY.seatsHeldNote}</p> : null}
        {holds ? <p>{WANDERLUST_COPY.yourSeat}</p> : null}
        {!upcoming ? <p>{table.status === "cancelled" ? WANDERLUST_COPY.closed : WANDERLUST_COPY.started}</p> : null}
        {upcoming && holds && board.writes ? (
          <ResultForm action={releaseWanderlustSeat} submit={WANDERLUST_COPY.release} done={WANDERLUST_COPY.releaseOk}>
            <input type="hidden" name="table_id" value={table.id} />
          </ResultForm>
        ) : null}
        {canClaim && board.viewerKey && board.writes ? (
          <ResultForm action={claimWanderlustSeat} submit={WANDERLUST_COPY.claim} done={WANDERLUST_COPY.claimOk}>
            <input type="hidden" name="table_id" value={table.id} />
            <label>
              <input type="checkbox" name="age_confirmed" value="yes" required /> {WANDERLUST_COPY.ageCheck}
            </label>
          </ResultForm>
        ) : null}
        {upcoming && !holds && open <= 0 ? <p>{WANDERLUST_COPY.full}</p> : null}
        {showSignIn ? (
          <>
            <SignInPrompt label={WANDERLUST_COPY.signIn} next={next} />
            {board.sampleAllowed ? (
              <ResultForm action={continueAsSamplePlayer} submit={WANDERLUST_COPY.sample}>
                <input type="hidden" name="next" value={next} />
                <p className="text-mute">{WANDERLUST_COPY.sampleNote}</p>
              </ResultForm>
            ) : null}
          </>
        ) : null}
        {canClaim && board.source === "fixture" && !board.writes && !board.sampleAllowed ? <p>{WANDERLUST_COPY.readOnly}</p> : null}
        <p>
          <Link href="/wanderlust">{WANDERLUST_COPY.back}</Link>
        </p>
      </Panel>
    </Page>
  );
}
