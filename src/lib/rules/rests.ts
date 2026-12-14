/** Short rest and long rest. SRD 5.2: a long rest restores every spent hit die. */

export function hitDieAverage(sides: number): number {
  return Math.floor(sides / 2) + 1;
}

/** Each spent die heals at least 1, after the Constitution modifier. */
export function hitDieHeal(input: { sides: number; conMod: number; mode: "roll" | "average"; roll?: number }): { heal: number; detail: string } {
  const die = input.mode === "average" ? hitDieAverage(input.sides) : Math.max(1, Math.floor(input.roll ?? 1));
  const heal = Math.max(1, die + input.conMod);
  const how = input.mode === "average" ? `average ${die}` : `rolled ${die}`;
  const mod = input.conMod >= 0 ? `+ ${input.conMod}` : `- ${Math.abs(input.conMod)}`;
  return { heal, detail: `${how} ${mod} = ${heal}` };
}

/**
 * Hit dice after a long rest. SRD 5.2 restores every spent hit die,
 * so you finish with your full total. You cannot end above that total.
 */
export function longRestHitDice(total: number, left: number): number {
  if (total < 1) return 0;
  const safeTotal = Math.floor(total);
  const safeLeft = Math.min(safeTotal, Math.max(0, Math.floor(left)));
  return safeLeft + (safeTotal - safeLeft);
}
