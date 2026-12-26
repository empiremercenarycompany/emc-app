import { normalizePlay } from "@/lib/rules/play-state";

/** Read-only carried list and coins from the table card. */
export function GearInventory({ play }: { play: unknown }) {
  const card = normalizePlay(play);
  return (
    <div className="flex flex-col gap-2">
      {card.gear.length === 0 ? <p className="text-mute">Nothing carried yet.</p> : null}
      {card.gear.length > 0 ? (
        <ul>
          {card.gear.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      <p>
        Gold {card.gp} · Silver {card.sp} · Copper {card.cp}
      </p>
    </div>
  );
}
