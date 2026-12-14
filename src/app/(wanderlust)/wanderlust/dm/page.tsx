import type { Metadata } from "next";
import Link from "next/link";
import { ResultForm } from "@/components/result-form";
import { SignInPrompt } from "@/components/sign-in-prompt";
import { Notice, Page, Panel } from "@/components/ui";
import { addWanderlustTable, cancelWanderlustTable } from "@/lib/wanderlust/actions";
import { phaseLabel, WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { loadStaffBoard } from "@/lib/wanderlust/load";
import { seatsLeft, seatsLeftLine, tablePhase } from "@/lib/wanderlust/model";
import { formatTableWhen } from "@/lib/wanderlust/time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: { absolute: "DM view · Wanderlust" } };

export default async function WanderlustDmPage() {
  const board = await loadStaffBoard();
  const now = new Date();
  const tables = board.tables.slice().sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return (
    <Page title={WANDERLUST_COPY.dmTitle} lede={WANDERLUST_COPY.dmLede}>
      <Notice>{WANDERLUST_COPY.placeholder}</Notice>
      {board.notice ? <Notice>{board.notice}</Notice> : null}
      {board.staff === false && !board.viewerKey ? <SignInPrompt label={WANDERLUST_COPY.dmSignIn} next="/wanderlust/dm" /> : null}
      <Panel title="Tables">
        <p className="text-mute">{WANDERLUST_COPY.timeZone}</p>
        {tables.length === 0 ? <p>{WANDERLUST_COPY.empty}</p> : null}
        <ul className="flex flex-col gap-3">
          {tables.map((table) => {
            const when = formatTableWhen(table.startsAt, table.endsAt);
            const open = seatsLeft(table.capacity, table.claimedBy.length);
            return (
              <li key={table.id} className="border border-steel p-2">
                <h3>{table.title}</h3>
                <p>{when.date}</p>
                <p>{when.time}</p>
                <p>{seatsLeftLine(open)}</p>
                <p>{phaseLabel(tablePhase(table, now))}</p>
                <p>
                  <Link href={`/wanderlust/tables/${table.id}`}>{WANDERLUST_COPY.viewTable}</Link>
                </p>
                {board.writes && table.status === "scheduled" ? (
                  <ResultForm action={cancelWanderlustTable} submit={WANDERLUST_COPY.cancelTable} secondary>
                    <input type="hidden" name="table_id" value={table.id} />
                  </ResultForm>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Panel>
      {board.writes ? (
        <Panel title={WANDERLUST_COPY.addTable}>
          <ResultForm action={addWanderlustTable} submit={WANDERLUST_COPY.addTable}>
            <label>
              {WANDERLUST_COPY.titleLabel}
              <input name="title" required maxLength={80} placeholder={WANDERLUST_COPY.titleHint} />
            </label>
            <label>
              {WANDERLUST_COPY.dateLabel}
              <input type="date" name="date" required />
            </label>
            <label>
              {WANDERLUST_COPY.startLabel}
              <input type="time" name="start" required />
            </label>
            <label>
              {WANDERLUST_COPY.endLabel}
              <input type="time" name="end" required />
            </label>
            <label>
              {WANDERLUST_COPY.capacityLabel}
              <input name="capacity" required inputMode="numeric" defaultValue="5" />
            </label>
          </ResultForm>
        </Panel>
      ) : (
        <p className="text-mute">{WANDERLUST_COPY.dmReadOnly}</p>
      )}
    </Page>
  );
}
