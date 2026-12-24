import Link from "next/link";
import { GazetteMasthead } from "@/components/gazette/masthead";
import {
  GAZETTE_FIRST_ISSUE_NOTICE,
  formatGazetteDate,
  gazetteIssuePath,
  type GazetteIssue,
} from "@/lib/gazette/issues";

export function GazetteIssueReader({
  issue,
  bannerSrc,
}: {
  issue: GazetteIssue;
  bannerSrc: string | null;
}) {
  return (
    <article className="gazette-sheet span-all" data-testid="gazette-issue">
      <GazetteMasthead issue={issue} bannerSrc={bannerSrc} />
      {issue.status === "upcoming" ? (
        <p className="gazette-notice" data-testid="gazette-upcoming-notice">
          {GAZETTE_FIRST_ISSUE_NOTICE}
        </p>
      ) : null}
      <p className="gazette-kicker">
        {issue.status === "upcoming" ? "Upcoming Sunday issue" : "Sunday issue"}
      </p>
      <h2 className="gazette-headline">{issue.title}</h2>
      {issue.subtitle && issue.subtitle !== GAZETTE_FIRST_ISSUE_NOTICE ? (
        <p className="gazette-deck">{issue.subtitle}</p>
      ) : null}
      {issue.sections.map((section, index) => (
        <section key={`${issue.slug}-${index}`} className="gazette-section">
          {section.heading ? <h3>{section.heading}</h3> : null}
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      ))}
    </article>
  );
}

export function GazetteArchive({ issues }: { issues: readonly GazetteIssue[] }) {
  return (
    <section className="gazette-archive span-all" data-testid="gazette-archive">
      <h2>Sunday archive</h2>
      <ol>
        {issues.map((issue) => (
          <li key={issue.slug}>
            <Link href={gazetteIssuePath(issue)}>
              <span className="gazette-archive-issue">Issue {issue.issueNumber}</span>
              <span className="gazette-archive-date">{formatGazetteDate(issue.publishedDate)}</span>
              <span className="gazette-archive-title">{issue.title}</span>
              <span className="gazette-archive-status">
                {issue.status === "upcoming" ? "Upcoming" : "Published"}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function GazetteHome({
  latest,
  upcoming,
  archive,
  bannerSrc,
}: {
  latest: GazetteIssue | null;
  upcoming: GazetteIssue | null;
  archive: readonly GazetteIssue[];
  bannerSrc: string | null;
}) {
  const featured = latest ?? upcoming;
  return (
    <div className="gazette-home span-all">
      {featured ? (
        <GazetteIssueReader issue={featured} bannerSrc={bannerSrc} />
      ) : (
        <>
          <GazetteMasthead bannerSrc={bannerSrc} />
          <p className="gazette-notice">{GAZETTE_FIRST_ISSUE_NOTICE}</p>
        </>
      )}
      {latest && upcoming ? (
        <p className="gazette-notice">
          Next issue: Issue {upcoming.issueNumber}, {formatGazetteDate(upcoming.publishedDate)}.
        </p>
      ) : null}
      <GazetteArchive issues={archive} />
    </div>
  );
}
