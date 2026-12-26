import Link from "next/link";
import { ResultForm } from "@/components/result-form";
import { Panel } from "@/components/ui";
import { markAttendance } from "@/lib/actions/activity";
import { formatMuster } from "@/lib/rules/dates";
import { SATURDAY_TABLE_COPY } from "@/content/saturday-tables";
import { attendanceOpen } from "@/lib/rules/table-sessions";

export type SaturdayCardModel = {
  squadName: string;
  nextDate: string | null;
  slotLabel: string | null;
  location: string;
  mates: string[];
  sessionId: string | null;
  today: string | null;
};

export function SaturdayCard({ card }: { card: SaturdayCardModel }) {
  const gameDay = Boolean(card.sessionId && attendanceOpen(card.nextDate, card.today));
  return (
    <Panel title="Your Saturday" wide>
      <p>{card.squadName}</p>
      <p>
        {card.nextDate ? formatMuster(card.nextDate) : "Next date not posted yet."}
        {card.slotLabel ? ` · ${card.slotLabel} Mountain Time` : ""}
      </p>
      <p>{card.location}</p>
      {card.mates.length > 0 ? (
        <ul>
          {card.mates.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      ) : (
        <p className="text-mute">Squad names show here when a squad is assigned.</p>
      )}
      {gameDay && card.sessionId ? (
        <ResultForm action={markAttendance} submit="I'm here" primary>
          <input type="hidden" name="session_id" value={card.sessionId} />
        </ResultForm>
      ) : (
        <Link className="button" href="/schedule">
          Open schedule
        </Link>
      )}
      <p className="text-mute">{SATURDAY_TABLE_COPY.squadByTime}</p>
    </Panel>
  );
}
