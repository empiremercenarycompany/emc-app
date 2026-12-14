import type { Metadata } from "next";
import Link from "next/link";
import { Notice, Page, Panel } from "@/components/ui";
import { WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { loadBoard } from "@/lib/wanderlust/load";
import { publicTables } from "@/lib/wanderlust/model";
import { formatTableWhen } from "@/lib/wanderlust/time";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: { absolute: "Schedule · Wanderlust" } };

export default async function WanderlustSchedulePage() {
  const board = await loadBoard();
  const now = new Date();
  const tables = publicTables(board.tables, now, board.viewerKey, formatTableWhen);
  return (
    <Page title={WANDERLUST_COPY.scheduleTitle} lede={WANDERLUST_COPY.scheduleLede}>
      <Notice>{WANDERLUST_COPY.placeholder}</Notice>
      {board.notice ? <Notice>{board.notice}</Notice> : null}
      <Panel title="Upcoming tables">
        <p className="text-mute">{WANDERLUST_COPY.timeZone}</p>
        <p className="text-mute">{WANDERLUST_COPY.age}</p>
        <p>
          <Link href="/wanderlust/sign-ups">{WANDERLUST_COPY.signupsLink}</Link>
        </p>
        {tables.length === 0 ? <p>{WANDERLUST_COPY.empty}</p> : null}
        <ul className="flex flex-col gap-3">
          {tables.map((table) => (
            <li key={table.id} className="border border-steel p-2">
              <h3>{table.title}</h3>
              <p>{table.date}</p>
              <p>{table.time}</p>
              <p>{table.seatsLine}</p>
              {table.viewerHolds ? <p>{WANDERLUST_COPY.yourSeat}</p> : null}
              <p>
                <Link href={`/wanderlust/tables/${table.id}`}>{WANDERLUST_COPY.viewTable}</Link>
              </p>
            </li>
          ))}
        </ul>
      </Panel>
    </Page>
  );
}
