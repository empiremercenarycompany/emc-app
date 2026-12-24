/**
 * Greenmantle Gazette issues live in this file.
 * Sunday updates are a one-file edit: fill Issue copy, set status to published,
 * and add the next Sunday as upcoming. No database table is involved.
 *
 * Leave editor and reporter unset until those names are approved.
 * Do not invent lore, NPC names, or a promotion title here.
 */

export type GazetteIssueStatus = "published" | "upcoming";

export type GazetteSection = {
  heading?: string;
  paragraphs: string[];
};

export type GazetteIssue = {
  slug: string;
  issueNumber: number;
  publishedDate: string;
  title: string;
  subtitle: string;
  bannerImage?: string;
  editor?: string;
  reporter?: string;
  sections: GazetteSection[];
  status: GazetteIssueStatus;
};

export const GAZETTE_NAME = "Greenmantle Gazette";
export const GAZETTE_FRAMING = "Published Sundays from House Greenmantle";
export const GAZETTE_FIRST_ISSUE_NOTICE = "First issue publishes Sunday, Dec 27, 2026";
export const GAZETTE_UNNAMED_CREDIT = "[To be named]";
export const GAZETTE_DEFAULT_BANNER = "/images/gazette-banner.png";

export const GAZETTE_ISSUES: readonly GazetteIssue[] = [
  {
    slug: "issue-1",
    issueNumber: 1,
    publishedDate: "2026-12-27",
    title: "Issue 1",
    subtitle: GAZETTE_FIRST_ISSUE_NOTICE,
    sections: [],
    status: "upcoming",
  },
];

export function gazetteCredit(name: string | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : GAZETTE_UNNAMED_CREDIT;
}

export function formatGazetteDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, received ${iso}`);
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(day);
}

export function gazetteIssuePath(issue: Pick<GazetteIssue, "slug">): string {
  return `/gazette/${issue.slug}`;
}

function byNewest(a: GazetteIssue, b: GazetteIssue): number {
  if (a.issueNumber !== b.issueNumber) return b.issueNumber - a.issueNumber;
  return b.publishedDate.localeCompare(a.publishedDate);
}

function bySoonest(a: GazetteIssue, b: GazetteIssue): number {
  if (a.publishedDate !== b.publishedDate) return a.publishedDate.localeCompare(b.publishedDate);
  return a.issueNumber - b.issueNumber;
}

/** Full archive, newest issue first. Includes the upcoming Sunday issue. */
export function getGazetteArchive(issues: readonly GazetteIssue[] = GAZETTE_ISSUES): GazetteIssue[] {
  return [...issues].sort(byNewest);
}

export function getGazetteIssue(
  slug: string,
  issues: readonly GazetteIssue[] = GAZETTE_ISSUES,
): GazetteIssue | null {
  return issues.find((issue) => issue.slug === slug) ?? null;
}

/** Latest published Sunday issue, or null before Issue 1 is published. */
export function getLatestPublishedIssue(issues: readonly GazetteIssue[] = GAZETTE_ISSUES): GazetteIssue | null {
  return issues.filter((issue) => issue.status === "published").sort(byNewest)[0] ?? null;
}

/** Next Sunday issue still marked upcoming, or null when none is waiting. */
export function getUpcomingIssue(issues: readonly GazetteIssue[] = GAZETTE_ISSUES): GazetteIssue | null {
  return issues.filter((issue) => issue.status === "upcoming").sort(bySoonest)[0] ?? null;
}

export function gazetteBannerCandidate(issue?: GazetteIssue | null): string {
  const custom = issue?.bannerImage?.trim();
  return custom || GAZETTE_DEFAULT_BANNER;
}

export function gazettePublicText(issues: readonly GazetteIssue[] = GAZETTE_ISSUES): string {
  return [
    GAZETTE_NAME,
    GAZETTE_FRAMING,
    GAZETTE_FIRST_ISSUE_NOTICE,
    GAZETTE_UNNAMED_CREDIT,
    ...issues.flatMap((issue) => [
      issue.slug,
      issue.title,
      issue.subtitle,
      issue.editor ?? "",
      issue.reporter ?? "",
      ...issue.sections.flatMap((section) => [section.heading ?? "", ...section.paragraphs]),
    ]),
  ].join("\n");
}
