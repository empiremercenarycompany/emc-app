/** Short rest and long rest. SRD 5.2, with the approved long-rest hit die count. */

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
 * Hit dice regained on a long rest: half the total, rounded down, at least 1.
 * You cannot end with more dice than your total.
 */
export function longRestHitDice(total: number, left: number): number {
  if (total < 1) return 0;
  const safeLeft = Math.min(total, Math.max(0, left));
  const regain = Math.max(1, Math.floor(total / 2));
  return Math.min(total, safeLeft + regain);
}
