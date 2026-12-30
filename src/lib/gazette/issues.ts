/**
 * Greenmantle Gazette issues live in this file.
 * Sunday updates are a one-file edit: fill Issue copy, set status to published,
 * and add the next Sunday as upcoming. No database table is involved.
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
export const GAZETTE_DEFAULT_BANNER = "/images/gazette-banner.jpg";

export const GAZETTE_ISSUES: readonly GazetteIssue[] = [
  {
    slug: "issue-1",
    issueNumber: 1,
    publishedDate: "2026-12-27",
    title: "Citadel Affair Settled as Order Draws Down in Bleakspire",
    subtitle: "Issue No. 1 (New Year's Edition)",
    bannerImage: "/images/gazette-banner.jpg",
    editor: "Vaelen Orr",
    reporter: "Tamsin Reed",
    status: "published",
    sections: [
      {
        heading: "Citadel Affair Settled as Order Draws Down in Bleakspire",
        paragraphs: [
          "The upheaval at the Alchemist Citadel has come to a close, and Bleakspire enters the new year under a quieter arrangement than it has known in some time.",
          "Theodor Rosemary, long the subject of public charges of embezzlement, fraud, and the attempted murder of Saffron, met his end within the Citadel when members of the Empire Mercenary Company forced their way in. The Company has since been recognized as mercenary operators within the Order's domain.",
          "In the days that followed, the Alchemist Order has largely departed Bleakspire. It leaves behind a small, handpicked contingent of guards and bureaucrats, chosen by Saffron, now Chief Liaison of Bleakspire. The Chief Liaison's office will keep civic affairs with the Order orderly through the transition, and residents with business before the Order are asked to bring it to her staff. Regular packet ships to Port Dawnreach have also resumed ahead of the winter gales, though the Chief Liaison's office has offered no comment on what dispatches went out on the last tide.",
          "Through these unsettled days, House Greenmantle has been a steady presence. Dananir Greenmantle has worked to keep calm and continuity in the city, and the established houses of Bleakspire have held to the orderly ways that have long served it. Several of the city's leading houses have been careful to distance themselves from the recent irregularities associated with the departed Rosemary faction, with House Greenmantle's own prior dealings with the former Citadel having been strictly civic in nature, and have welcomed a return to proper conduct.",
          "The Company, for its part, has promised the Order that it will explore the ruins in the area and report back its findings. The promise is noted. Yet the manner of the Citadel affair, loud, forceful, and settled by arms, has not gone unremarked. The Company is effective in a brawl, perhaps, though residents of Manor Ward and Old Town may quietly wonder whether swords-for-hire are suited to the steady business of governing a city. Good intentions, some observe, do not always arrive quietly.",
        ],
      },
      {
        heading: "The City Looks to the New Year",
        paragraphs: [
          "Winter is settling over Bleakspire, and with it the violent storms and harsh cold the city knows well. Civic nerves are thin after the events at the Citadel, but the mood in the markets is one of cautious hope.",
          "Merchants are watching for steadier trade and for ships and carts to move without disruption. Shopkeepers in the Market Ward speak of quieter streets and of a year in which ordinary business can be done without alarm. Householders speak of repairs that winter will test.",
          "What the city wants most, many say, is steadiness: familiar hands, known customs, and the patience to rebuild trust. House Greenmantle and the established order of Bleakspire stand ready to provide exactly that.",
        ],
      },
      {
        heading: "A Note from the Editor",
        paragraphs: [
          "The Greenmantle Gazette begins with a simple purpose: to tell Bleakspire what is happening in its streets and what its people think, fairly and with care for the order that has carried this city through harder winters than this one. We will report the Company's deeds as we find them, and we trust our readers to judge them for themselves.",
          "Vaelen Orr, Editor",
        ],
      },
    ],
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

/** In-world issue label. Real-world calendar dates stay off the Gazette. */
export function gazetteIssueLabel(issue: Pick<GazetteIssue, "issueNumber">): string {
  return `Issue No. ${issue.issueNumber}`;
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
      issue.bannerImage ?? "",
      ...issue.sections.flatMap((section) => [section.heading ?? "", ...section.paragraphs]),
    ]),
  ].join("\n");
}
