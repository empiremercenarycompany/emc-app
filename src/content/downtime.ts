/** Downtime tab copy. Earn numbers come from staff config. Training costs come from the locked tiers. */

import { LOCKED_DOWNTIME_TIERS, downtimeChance, downtimeDc, downtimeNeedLine } from "@/lib/rules/downtime";

export type DowntimeCopyConfig = {
  perSession: number;
  perLog: number;
  logWeekCap: number;
  minTry?: number;
};

function unit(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function downtimeRulesCopy(config: DowntimeCopyConfig) {
  const sessionLine = `${unit(config.perSession, "downtime point")} for each session you attend. Your squad plays every other Saturday.`;
  const logLine = `${unit(config.perLog, "downtime point")} for each Intelligence, Wisdom, or Charisma goal you log, up to ${unit(config.logWeekCap, "downtime point")} a week.`;
  return {
    title: "Downtime",
    intro: "Downtime is what your character does between adventures. Earn downtime points, then spend them to train in something new.",
    howTitle: "How it works",
    how: [
      "Earn downtime points. Come to your session and log your mental and social goals.",
      "Pick something to learn. Each one takes a set number of successes.",
      "Spend downtime points to try for a success. The more downtime points you put into one try, the better your odds.",
    ],
    earnTitle: "How you earn downtime points",
    earn: [
      sessionLine,
      logLine,
      "An Intelligence or Wisdom goal counts after its five checks are on. A Charisma goal counts when you log it. A Constitution goal does not earn downtime points. A log that is still waiting for approval does not count yet.",
      "Nothing dated before January 1, 2027 earns downtime points.",
    ],
    separate: "Downtime points are separate from Growth. Spending one never uses the other.",
    learnTitle: "What you can learn",
    learn: LOCKED_DOWNTIME_TIERS.map((tier) => ({
      name: tier.id === "language_or_tool" ? "A language or a tool" : tier.name,
      meaning:
        tier.id === "language_or_tool"
          ? "Your character knows another language, or trains with a set of tools."
          : tier.id === "weapon_proficiency"
            ? "Training with a single kind of weapon."
            : tier.id === "martial_weapons"
              ? "Training with the whole group of heavier, military-style weapons."
              : tier.id === "skill_proficiency"
                ? "Training in one skill, like sneaking or persuading."
                : "Training to wear a type of armor properly.",
      successes: tier.successesRequired,
    })).sort((a, b) => a.successes - b.successes || a.name.localeCompare(b.name)),
    spendTitle: "Spending downtime points",
    spendIntro: "Choose how many downtime points to put into one try. Then roll a d20, the 20-sided die. If you roll the target number or higher, you earn one success.",
    spendRows: [1, 2, 3, 4, 5].filter((spend) => spend >= (config.minTry ?? 2)).map((spend) => ({
      spend,
      need: downtimeNeedLine(spend),
      chance: spend === 5 ? "Guaranteed" : `${downtimeChance(spend)}%`,
      dc: downtimeDc(spend),
    })),
    spendNotes: [
      "It's a plain roll. Nothing gets added to it, so the odds are the same for everyone.",
      "You can split your downtime points across several tries, and you don't have to use them all at once.",
      "If a roll misses, you only lose the downtime points you put into that try. The successes you've already earned stay.",
    ],
    beforeTitle: "Good to know before you spend",
    before: "Saving up goes further. On average, 4 or 5 downtime points per try gets you the most for your downtime points. A try needs at least 2 downtime points.",
    guaranteedTitle: "Spending 5 downtime points on every success gives you a guaranteed total:",
    guaranteed: LOCKED_DOWNTIME_TIERS.map((tier) => ({
      name: tier.id === "language_or_tool" ? "A language or a tool" : tier.name,
      total: tier.successesRequired * 5,
    })),
    example:
      "You're learning a language and have 1 of 4 successes. You put 3 downtime points into a try, so you need a 10 or higher. You roll a 12. Now you have 2 of 4. If you had rolled a 7, you'd have spent those 3 downtime points and still have 1 of 4.",
    dmNote: "Your DM records the roll and the result.",
  };
}

export function downtimeBalanceLabel(count: number): string {
  return `${count} downtime point${count === 1 ? "" : "s"}`;
}

export function downtimeEmptyBalance(): string {
  return "No downtime points yet. You'll earn downtime points when you attend a session or log an Intelligence, Wisdom, or Charisma goal that counts.";
}

export function downtimeNothingChosen(): string {
  return "Pick something for your character to learn.";
}

export function downtimeProgress(successes: number, required: number): string {
  return `${successes} of ${required} successes`;
}

export function downtimeOneAway(training: string): string {
  return `One more success and ${training} is yours.`;
}

export function downtimeMoreForGuarantee(missing: number): string {
  return `${missing} more for a guaranteed success.`;
}

export function downtimeConfirmSpend(spend: number): string {
  if (spend === 5) return "Spend 5 downtime points for a guaranteed success?";
  const dc = downtimeDc(spend);
  const need = dc === 20 ? "20" : `${dc} or higher`;
  return `Spend ${spend} downtime point${spend === 1 ? "" : "s"}? You need ${need} (${downtimeChance(spend)}%). Your DM will record the roll.`;
}

export function downtimeWaitingForDm(): string {
  return "Waiting for your DM to record the roll.";
}

export function downtimeSuccess(successes: number, required: number): string {
  return `Success. You're at ${successes} of ${required}.`;
}

export function downtimeMiss(spend: number, successes: number): string {
  if (successes <= 0) return `Not this time. Those ${spend} downtime points are spent.`;
  return `Not this time. Those ${spend} downtime points are spent, and your ${successes} successes are safe.`;
}

export function downtimeWeekCapReached(cap: number): string {
  if (cap === 2) return "You've earned both downtime points from goals this week.";
  return `You've earned the ${cap} downtime points from goals this week.`;
}

export function downtimeFinished(character: string, training: string): string {
  return `Training complete. ${character} has learned ${training}.`;
}
