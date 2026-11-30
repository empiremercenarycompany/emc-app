import { duplicateGoalTitle } from "@/lib/rules/goal-title";

/**
 * CMART is the journal rule for Intelligence and Wisdom goals.
 * Each letter keeps the journal meaning. The form asks for that meaning
 * in plain language. A filled answer satisfies that letter.
 * scoring_config.mental_goal_cmart = false turns the requirement off.
 * The five yes/no columns stay what scoring and the database read.
 */
export const CMART_CHECKS = [
  {
    id: "cmart_clear",
    letter: "C",
    name: "Clear",
    prompt: "Say what you will do, in words a squadmate can follow.",
    ask: "What will you do? Say it so someone else could follow.",
    example: "Walk for twenty minutes after dinner",
  },
  {
    id: "cmart_measurable",
    letter: "M",
    name: "Measurable",
    prompt: "Say how you will know it happened.",
    ask: "How will you know it happened?",
    example: "The days are marked on my calendar",
  },
  {
    id: "cmart_attainable",
    letter: "A",
    name: "Attainable",
    prompt: "You can finish it with the days and tools you have.",
    ask: "Can you finish it with the days and tools you already have?",
    example: "Yes. I have evenings and shoes",
  },
  {
    id: "cmart_relevant",
    letter: "R",
    name: "Relevant",
    prompt: "It feeds Intelligence or Wisdom, or the work in front of you.",
    ask: "How does this help your memory and clear thinking, your awareness and good judgment, or the work in front of you?",
    example: "A walk clears my head so I can think",
  },
  {
    id: "cmart_timed",
    letter: "T",
    name: "Timed",
    prompt: "Name the day it is due. An order without a deadline is a wish.",
    ask: "What day is it due?",
    example: "This Friday",
  },
] as const;

export type CmartId = (typeof CMART_CHECKS)[number]["id"];
export type CmartAnswers = Record<CmartId, string>;

/** Hidden join between the words a player reads and the answers we restore on edit. */
export const CMART_MARKER = "\n\n@@cmart@@";

const DETAIL_LINES: { id: CmartId; label: string }[] = [
  { id: "cmart_measurable", label: "How you'll know" },
  { id: "cmart_attainable", label: "You can finish it" },
  { id: "cmart_relevant", label: "Why it matters" },
  { id: "cmart_timed", label: "Due" },
];

export function mentalCategory(category: string): boolean {
  return category === "intelligence" || category === "wisdom";
}

/** Missing config means the requirement stays on. */
export function cmartRequired(flag: boolean | null | undefined): boolean {
  return flag !== false;
}

export function cmartComplete(flags: Partial<Record<CmartId, boolean>>): boolean {
  return CMART_CHECKS.every((check) => flags[check.id] === true);
}

export function mentalGoalActive(input: {
  category: string;
  required: boolean;
  flags: Partial<Record<CmartId, boolean>>;
}): boolean {
  if (!mentalCategory(input.category) || !input.required) return true;
  return cmartComplete(input.flags);
}

export function emptyCmartAnswers(): CmartAnswers {
  return {
    cmart_clear: "",
    cmart_measurable: "",
    cmart_attainable: "",
    cmart_relevant: "",
    cmart_timed: "",
  };
}

export function cleanCmartAnswer(value: string): string {
  return value.replaceAll(CMART_MARKER, " ").replace(/\s+/g, " ").trim();
}

export function cmartFieldsPresent(formData: FormData): boolean {
  return CMART_CHECKS.some((check) => formData.has(check.id));
}

export function readCmartAnswers(formData: FormData): CmartAnswers {
  const answers = emptyCmartAnswers();
  for (const check of CMART_CHECKS) {
    answers[check.id] = cleanCmartAnswer(String(formData.get(check.id) ?? ""));
  }
  return answers;
}

/** A non-empty answer is that letter. Blank does not count. */
export function flagsFromAnswers(answers: Partial<Record<CmartId, string>>): Record<CmartId, boolean> {
  return Object.fromEntries(
    CMART_CHECKS.map((check) => [check.id, cleanCmartAnswer(answers[check.id] ?? "").length > 0]),
  ) as Record<CmartId, boolean>;
}

export function mentalGoalCounts(required: boolean, answers: Partial<Record<CmartId, string>>): boolean {
  if (!required) return true;
  return cmartComplete(flagsFromAnswers(answers));
}

/** Clear is the goal. The other answers sit under it, in words. */
export function cmartProse(answers: Partial<Record<CmartId, string>>): string {
  return DETAIL_LINES.map((line) => {
    const value = cleanCmartAnswer(answers[line.id] ?? "");
    return value ? `${line.label}: ${value}` : "";
  })
    .filter(Boolean)
    .join("\n");
}

export function goalFromAnswers(answers: Partial<Record<CmartId, string>>): { title: string; description: string | null } {
  const cleaned = emptyCmartAnswers();
  for (const check of CMART_CHECKS) cleaned[check.id] = cleanCmartAnswer(answers[check.id] ?? "");
  const title = cleaned.cmart_clear;
  if (!CMART_CHECKS.some((check) => cleaned[check.id])) return { title: "", description: null };
  return { title, description: `${cmartProse(cleaned)}${CMART_MARKER}${JSON.stringify(cleaned)}` };
}

export function visibleCmartDescription(description: string | null | undefined): string | null {
  if (!description) return null;
  const index = description.lastIndexOf(CMART_MARKER);
  const visible = (index === -1 ? description : description.slice(0, index)).trim();
  return visible || null;
}

export function parseCmartAnswers(description: string | null | undefined): CmartAnswers | null {
  if (!description) return null;
  const index = description.lastIndexOf(CMART_MARKER);
  if (index === -1) return null;
  try {
    const raw = JSON.parse(description.slice(index + CMART_MARKER.length)) as unknown;
    if (!raw || typeof raw !== "object") return null;
    const answers = emptyCmartAnswers();
    for (const check of CMART_CHECKS) {
      const value = (raw as Record<string, unknown>)[check.id];
      answers[check.id] = typeof value === "string" ? cleanCmartAnswer(value) : "";
    }
    return answers;
  } catch {
    return null;
  }
}

/** Older goals only have a title. That title is the Clear part. */
export function seedCmartAnswers(title: string, stored: CmartAnswers | null | undefined): CmartAnswers {
  if (stored) return stored;
  const answers = emptyCmartAnswers();
  answers.cmart_clear = cleanCmartAnswer(title);
  return answers;
}

/** Saving is allowed with empty parts. Only a missing Clear answer, or a duplicate, stops it. */
export function mentalGoalSaveError(
  answers: Partial<Record<CmartId, string>>,
  category: string,
  existing: { id?: string; category: string; title: string }[],
  goalId?: string | null,
): string | null {
  const title = cleanCmartAnswer(answers.cmart_clear ?? "");
  if (!title) return "Write what you will do.";
  if (duplicateGoalTitle(existing, category, title, goalId)) return "You already have that goal for this stat.";
  return null;
}
