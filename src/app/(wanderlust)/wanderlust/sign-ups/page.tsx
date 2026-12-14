import type { Metadata } from "next";
import Link from "next/link";
import { ResultForm } from "@/components/result-form";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { Notice, Page, Panel } from "@/components/ui";
import { continueAsSamplePlayer, releaseWanderlustSeat } from "@/lib/wanderlust/actions";
import { phaseLabel, WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { loadBoard } from "@/lib/wanderlust/load";
import { isUpcoming, seatsLeft, seatsLeftLine, tablePhase, tablesHeldBy } from "@/lib/wanderlust/model";
import { formatTableWhen } from "@/lib/wanderlust/time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: { absolute: "Your seats · Wanderlust" } };

export default async function WanderlustSignupsPage() {
  const board = await loadBoard();
  const now = new Date();
  const mine = tablesHeldBy(board.tables, board.viewerKey);
  return (
    <Page title={WANDERLUST_COPY.signupsTitle} lede={WANDERLUST_COPY.signupsLede}>
      <Notice>{WANDERLUST_COPY.placeholder}</Notice>
      {board.notice ? <Notice>{board.notice}</Notice> : null}
      <Panel title={WANDERLUST_COPY.signupsTitle}>
        {!board.viewerKey ? (
          <>
            <SignInPrompt label={WANDERLUST_COPY.signupsSignIn} next="/wanderlust/sign-ups" />
            {board.sampleAllowed ? (
              <ResultForm action={continueAsSamplePlayer} submit={WANDERLUST_COPY.sample}>
                <input type="hidden" name="next" value="/wanderlust/sign-ups" />
                <p className="text-mute">{WANDERLUST_COPY.sampleNote}</p>
              </ResultForm>
            ) : null}
          </>
        ) : null}
        {board.viewerKey && mine.length === 0 ? <p>{WANDERLUST_COPY.signupsEmpty}</p> : null}
        <ul className="flex flex-col gap-3">
          {mine.map((table) => {
            const when = formatTableWhen(table.startsAt, table.endsAt);
            const open = seatsLeft(table.capacity, table.claimedBy.length);
            const upcoming = isUpcoming(table, now);
            return (
              <li key={table.id} className="border border-steel p-2">
                <h3>{table.title}</h3>
                <p>{when.date}</p>
                <p>{when.time}</p>
                <p>{seatsLeftLine(open)}</p>
                <p>{phaseLabel(tablePhase(table, now))}</p>
                <p>{WANDERLUST_COPY.yourSeat}</p>
                <p>
                  <Link href={`/wanderlust/tables/${table.id}`}>{WANDERLUST_COPY.viewTable}</Link>
                </p>
                {upcoming && board.writes ? (
                  <ResultForm action={releaseWanderlustSeat} submit={WANDERLUST_COPY.release} done={WANDERLUST_COPY.releaseOk}>
                    <input type="hidden" name="table_id" value={table.id} />
                  </ResultForm>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Panel>
    </Page>
  );
}
