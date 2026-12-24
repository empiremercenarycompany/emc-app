export type DiscordKind = "checkin" | "thursday" | "saturday";

export function formatCheckin(input: {
  name: string;
  squad: string;
  week: string;
  score: number;
}): string {
  return `${input.squad} · ${input.name} · week ${input.week} · Clearance mark ${input.score}/2`;
}

export function formatThursdayReminder(input: { week: string }): string {
  return `Thursday reminder · week ${input.week} · check-in closes Friday 11:59 PM Mountain time.`;
}

export function formatSaturdayTally(input: { squad: string; earned: number; possible: number }): string {
  return `Saturday tally · ${input.squad} · ${input.earned} of ${input.possible}`;
}

/**
 * Discord stays off until John configures a provider.
 * This never calls the network. There is no webhook in the repo.
 */
export function deliverDiscord(enabled: boolean): { sent: false; reason: "disabled" | "unconfigured" } {
  if (!enabled) return { sent: false, reason: "disabled" };
  return { sent: false, reason: "unconfigured" };
}

/** One active challenge line: `title: current / target unit`. */
export type DiscordChallengeLine = {
  title: string;
  current: number;
  target: number | null;
  unit: string | null;
};

export type DiscordProgressPost = {
  characterName: string;
  squadName: string | null;
  logged: string;
  weekWorkouts: number;
  squadChallenges: DiscordChallengeLine[];
  companyChallenges: DiscordChallengeLine[];
};

const DISCORD_CONTENT_LIMIT = 1900;

/** Collapse player-controlled labels so a Discord post stays one scannable line. */
export function plainDiscordLabel(value: string, fallback: string): string {
  const cleaned = value.replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback;
  return cleaned.length > 80 ? `${cleaned.slice(0, 77)}...` : cleaned;
}

export function formatChallengeProgress(line: DiscordChallengeLine): string {
  const title = plainDiscordLabel(line.title, "Challenge");
  const unit = line.unit?.trim() ? plainDiscordLabel(line.unit, "") : "";
  const unitSuffix = unit ? ` ${unit}` : "";
  if (line.target != null) return `${title}: ${line.current} / ${line.target}${unitSuffix}`;
  return `${title}: ${line.current}${unitSuffix}`;
}

export function formatWeekWorkoutProgress(count: number): string {
  if (count === 1) return "1 workout this week";
  return `${Math.max(0, count)} workouts this week`;
}

/**
 * Punchy Discord copy. Callers pass `characters.name` only — never a real name,
 * email, or free-text workout note.
 */
export function formatProgressPost(input: DiscordProgressPost): string {
  const name = plainDiscordLabel(input.characterName, "A mercenary");
  const squad = input.squadName ? plainDiscordLabel(input.squadName, "") : "";
  const header = squad ? `${name} · ${squad}` : name;
  const lines = [header, plainDiscordLabel(input.logged, "Logged progress"), formatWeekWorkoutProgress(input.weekWorkouts)];

  if (input.squadChallenges.length > 0) {
    lines.push("", "Squad challenges");
    for (const challenge of input.squadChallenges) lines.push(formatChallengeProgress(challenge));
  }
  if (input.companyChallenges.length > 0) {
    lines.push("", "Company challenges");
    for (const challenge of input.companyChallenges) lines.push(formatChallengeProgress(challenge));
  }

  const text = lines.join("\n");
  if (text.length <= DISCORD_CONTENT_LIMIT) return text;
  return `${text.slice(0, DISCORD_CONTENT_LIMIT - 3)}...`;
}
