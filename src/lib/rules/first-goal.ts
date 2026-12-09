import { CMART_CHECKS, goalFromAnswers, type CmartAnswers } from "./cmart";

export const GOAL_COACH_LINE = "Your coach can read your goals. Keep it to habits. No medical details needed.";

export const FIRST_GOAL_TILES = [
  {
    id: "constitution",
    title: "Sleep and food",
    stat: "Constitution",
    starters: ["Get enough sleep", "Meal prep", "Do the cardio"],
  },
  {
    id: "intelligence",
    title: "Sharp mind",
    stat: "Intelligence",
    starters: ["Read 20 minutes on 4 days", "Practice a language for 10 minutes", "Plan tomorrow tonight"],
  },
  {
    id: "wisdom",
    title: "Calm and awareness",
    stat: "Wisdom",
    starters: ["Write three lines in a journal", "Take a screen break at lunch", "Three slow breaths before meals"],
  },
  {
    id: "charisma",
    title: "People",
    stat: "Charisma",
    starters: ["Text one friend this week", "Say hi to someone new at the gym", "Invite a friend to a workout"],
  },
] as const;

export type FirstGoalTile = (typeof FIRST_GOAL_TILES)[number]["id"];

export const DAY_CHOICES = [
  { days: 1, label: "1" },
  { days: 2, label: "2" },
  { days: 3, label: "3" },
  { days: 4, label: "4" },
  { days: 7, label: "Every day" },
] as const;

export function signupPrompt(goals: string[]): string | null {
  const first = goals.map((goal) => goal.trim()).find(Boolean);
  if (!first) return null;
  return `You told us: ${first}. Make it your first goal?`;
}

export function daysLabel(days: number): string {
  if (days >= 7) return "Every day";
  if (days === 1) return "1 day a week";
  return `${days} days a week`;
}

/** Half the days, and half the minutes when the sentence has a number of them. */
export function smallerHabit(text: string, days: number): { text: string; days: number } {
  const nextDays = Math.max(1, Math.floor(days / 2));
  const minutes = text.match(/(\d+)\s*minutes?/i);
  let next = text.trim();
  if (minutes) {
    const halved = Math.max(1, Math.floor(Number(minutes[1]) / 2));
    next = text.replace(minutes[0], `${halved} minutes`);
  }
  return { text: next, days: nextDays };
}

export function cmartFromTaps(input: {
  category: string;
  action: string;
  days: number;
  confidence: "yes" | "probably" | "unsure";
}): CmartAnswers {
  const action = input.action.trim();
  const days = daysLabel(input.days);
  const confidence =
    input.confidence === "yes"
      ? "Yes, easily"
      : input.confidence === "probably"
        ? "Probably"
        : "Let's make it smaller";
  const why =
    input.category === "intelligence"
      ? "It gives my mind a small practice."
      : input.category === "wisdom"
        ? "It keeps me steady when the day is loud."
        : input.category === "charisma"
          ? "It keeps me in touch with people."
          : "It keeps sleep, food, or easy cardio in the week.";
  return {
    cmart_clear: action,
    cmart_measurable: days,
    cmart_attainable: confidence,
    cmart_relevant: why,
    cmart_timed: "This week, and again until I change it",
  };
}

export function finishedFirstGoal(input: {
  category: string;
  action: string;
  days: number;
  confidence: "yes" | "probably" | "unsure";
}): { title: string; description: string | null; answers: CmartAnswers; counts: boolean } {
  const answers = cmartFromTaps(input);
  const built = goalFromAnswers(answers);
  const mental = input.category === "intelligence" || input.category === "wisdom";
  const counts = !mental || CMART_CHECKS.every((check) => answers[check.id].trim().length > 0);
  return { title: built.title, description: built.description, answers, counts };
}
