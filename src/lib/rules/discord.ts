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
  id?: string;
  title: string;
  current: number;
  target: number | null;
  unit: string | null;
};

export const MONTHLY_SCOREBOARD_TITLE = "Monthly Challenges Scoreboard";

/** Stable footer so later edits still find a scoreboard posted by this app. */
export const MONTHLY_SCOREBOARD_MARKER = "emc-monthly-scoreboard";

export type DiscordEmbedField = {
  name: string;
  value: string;
  inline?: boolean;
};

export type DiscordScoreboardEmbed = {
  title: string;
  description: string;
  color: number;
  fields: DiscordEmbedField[];
  footer?: { text: string };
};

export type DiscordProgressPost = {
  characterName: string;
  squadName: string | null;
  logged: string;
  weekWorkouts: number;
  squadChallenges: DiscordChallengeLine[];
  companyChallenges: DiscordChallengeLine[];
};

export type DiscordSquadWorkoutReport = {
  characterName: string;
  logged: string;
  weekWorkouts: number;
  squadChallenges: DiscordChallengeLine[];
};

export type DiscordSquadChallengeGroup = {
  squadName: string;
  challenges: DiscordChallengeLine[];
};

export type DiscordMonthlyChallengeTotal = {
  characterName: string;
  squadName: string | null;
  logged: string;
  squadChallengeGroups: DiscordSquadChallengeGroup[];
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

/**
 * 10-block Unicode bar. Filled blocks and the shown percent clamp to 0–100%
 * when current is past the target. A missing or non-positive target is 0%.
 */
export function renderProgressBar(
  current: number,
  target: number | null | undefined,
  unit?: string | null,
): string {
  const safeCurrent = Number.isFinite(current) ? current : 0;
  const safeTarget = target == null || !Number.isFinite(Number(target)) ? 0 : Number(target);
  const ratio = safeTarget <= 0 ? 0 : Math.min(1, Math.max(0, safeCurrent / safeTarget));
  const filled = safeTarget <= 0 ? 0 : Math.min(10, Math.max(0, Math.round(ratio * 10)));
  const percent = safeTarget <= 0 ? 0 : Math.min(100, Math.max(0, Math.round(ratio * 100)));
  const bar = `${"█".repeat(filled)}${"░".repeat(10 - filled)}`;
  const unitLabel = unit?.trim() ? ` ${plainDiscordLabel(unit, "")}` : "";
  const shownTarget = safeTarget <= 0 ? 0 : safeTarget;
  return `${bar} ${percent}% (${safeCurrent}/${shownTarget}${unitLabel})`;
}

export function formatChallengeProgressBar(line: DiscordChallengeLine): string {
  const title = plainDiscordLabel(line.title, "Challenge");
  return `${title}\n${renderProgressBar(line.current, line.target, line.unit)}`;
}

/** Compact squad tag for Discord copy. Known squads use CCC / RBM. */
export function compactSquadTag(squadName: string | null | undefined): string {
  if (!squadName?.trim()) return "";
  const slug = squadName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug === "rbm" || slug.includes("red-bull") || slug === "red-bull-monster") return "RBM";
  if (slug === "ccc" || slug.includes("cold-cut") || slug === "cold-cut-crew") return "CCC";
  if (slug.includes("mid-saturday")) return "Mid Saturday";
  return plainDiscordLabel(squadName, "");
}

/**
 * Latest-action line. Callers pass `characters.name` only — never a real name,
 * email, or workout note.
 */
export function formatLatestAction(input: {
  characterName: string;
  squadName: string | null;
  action: string;
}): string {
  const name = plainDiscordLabel(input.characterName, "A mercenary");
  const tag = compactSquadTag(input.squadName);
  const who = tag ? `${name} (${tag})` : name;
  return `${who} ${plainDiscordLabel(input.action, "logged progress")}`;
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

  return clipDiscordContent(lines.join("\n"));
}

function clipDiscordContent(text: string): string {
  if (text.length <= DISCORD_CONTENT_LIMIT) return text;
  return `${text.slice(0, DISCORD_CONTENT_LIMIT - 3)}...`;
}

/**
 * Squad training-log copy. Character name only — never a real name, email,
 * or free-text workout note. Company monthly totals stay off this post.
 * Kept to 1–2 lines, with a compact bar for the character's squad challenge.
 */
export function formatSquadWorkoutReport(input: DiscordSquadWorkoutReport): string {
  const name = plainDiscordLabel(input.characterName, "A mercenary");
  const logged = plainDiscordLabel(input.logged, "Logged progress");
  const header = `${name} · ${logged} · ${formatWeekWorkoutProgress(input.weekWorkouts)}`;
  const challenge = input.squadChallenges[0];
  if (!challenge) return clipDiscordContent(header);
  const title = plainDiscordLabel(challenge.title, "Challenge");
  const bar = renderProgressBar(challenge.current, challenge.target, challenge.unit);
  return clipDiscordContent(`${header}\n${title} ${bar}`);
}

function clipEmbedField(text: string): string {
  if (text.length <= 1024) return text;
  return `${text.slice(0, 1021)}...`;
}

function challengeFieldValue(lines: string[]): string {
  if (lines.length === 0) return "No active challenges.";
  return clipEmbedField(lines.join("\n\n"));
}

/**
 * Monthly challenge scoreboard embed. Cooperative framing, character name only.
 */
export function formatMonthlyScoreboardEmbed(input: DiscordMonthlyChallengeTotal): DiscordScoreboardEmbed {
  const companyLines = input.companyChallenges.map((challenge) => formatChallengeProgressBar(challenge));
  const squadLines: string[] = [];
  for (const group of input.squadChallengeGroups.filter((entry) => entry.challenges.length > 0)) {
    const squadLabel = plainDiscordLabel(group.squadName, "Squad");
    for (const challenge of group.challenges) {
      squadLines.push(`${squadLabel}\n${formatChallengeProgressBar(challenge)}`);
    }
  }

  return {
    title: MONTHLY_SCOREBOARD_TITLE,
    description: "Shared company and squad progress. Every log helps the whole company move forward.",
    color: 0xb08d3e,
    fields: [
      { name: "Company challenges", value: challengeFieldValue(companyLines) },
      { name: "Squad challenges", value: challengeFieldValue(squadLines) },
      {
        name: "Latest action",
        value: clipEmbedField(
          formatLatestAction({
            characterName: input.characterName,
            squadName: input.squadName,
            action: input.logged,
          }),
        ),
      },
    ],
    footer: { text: MONTHLY_SCOREBOARD_MARKER },
  };
}

/**
 * Monthly challenge channel copy: running totals plus who just contributed.
 * Callers pass `characters.name` only.
 */
export function formatMonthlyChallengeTotal(input: DiscordMonthlyChallengeTotal): string {
  const embed = formatMonthlyScoreboardEmbed(input);
  const lines = [embed.title, embed.description];
  for (const field of embed.fields) {
    lines.push("", field.name, field.value);
  }
  return clipDiscordContent(lines.join("\n"));
}

/** Highest newly crossed cooperative milestone, or null when none was crossed. */
export function detectCrossedMilestone(
  current: number,
  target: number | null | undefined,
  delta: number,
): 50 | 75 | 100 | null {
  if (!Number.isFinite(current) || !Number.isFinite(delta) || delta <= 0) return null;
  const safeTarget = target == null || !Number.isFinite(Number(target)) ? 0 : Number(target);
  if (safeTarget <= 0) return null;
  const previous = current - delta;
  const previousRatio = previous / safeTarget;
  const currentRatio = current / safeTarget;
  if (previousRatio < 1 && currentRatio >= 1) return 100;
  if (previousRatio < 0.75 && currentRatio >= 0.75) return 75;
  if (previousRatio < 0.5 && currentRatio >= 0.5) return 50;
  return null;
}

export function formatMilestoneCelebration(input: {
  title: string;
  current: number;
  target: number | null;
  unit: string | null;
  milestone: 50 | 75 | 100;
}): string {
  const title = plainDiscordLabel(input.title, "Challenge");
  const reached =
    input.milestone === 100 ? "The company completed" : `The company reached ${input.milestone}% on`;
  return clipDiscordContent(
    `${reached} ${title}\n${renderProgressBar(input.current, input.target, input.unit)}`,
  );
}
