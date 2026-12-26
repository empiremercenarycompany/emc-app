import Link from "next/link";
import { GROWTH_SLOTS, growthSlotStates, type SlotState } from "@/lib/rules/growth-line";

const WORD: Record<SlotState, string> = {
  empty: "empty",
  awaiting: "awaiting seal",
  sealed: "sealed",
};

export function GrowthSlots({
  rows,
}: {
  rows: { pool: string | null; sealedAt: string | null; amount: number; reversedAt?: string | null }[];
}) {
  const states = growthSlotStates(rows);
  return (
    <Link href="/character?tab=progress" className="block" aria-label="Growth slots. Open Progress.">
      <ul className="flex flex-wrap gap-2">
        {GROWTH_SLOTS.map((slot) => (
          <li key={slot.id} className="border border-steel px-2 py-1">
            {slot.label}
            <span className="block text-sm normal-case">{WORD[states[slot.id] ?? "empty"]}</span>
          </li>
        ))}
      </ul>
    </Link>
  );
}
