import { GazetteCrest } from "@/components/gazette/crest";
import {
  GAZETTE_FRAMING,
  GAZETTE_NAME,
  formatGazetteDate,
  gazetteCredit,
  type GazetteIssue,
} from "@/lib/gazette/issues";

export function GazetteMasthead({
  issue,
  bannerSrc,
}: {
  issue?: GazetteIssue | null;
  bannerSrc: string | null;
}) {
  return (
    <header className="gazette-masthead span-all">
      <div className="gazette-banner" data-testid="gazette-banner">
        {bannerSrc ? (
          // Custom Sunday banner. The SVG masthead stands in when the file is absent.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bannerSrc} alt={`${GAZETTE_NAME} banner`} />
        ) : (
          <GazetteCrest className="gazette-crest" />
        )}
      </div>
      <p className="gazette-kicker">{GAZETTE_FRAMING}</p>
      <h1 className="gazette-name">{GAZETTE_NAME}</h1>
      {issue ? (
        <p className="gazette-issue-line">
          Issue {issue.issueNumber} · {formatGazetteDate(issue.publishedDate)}
        </p>
      ) : (
        <p className="gazette-issue-line">Sunday edition</p>
      )}
      <dl className="gazette-credits">
        <div>
          <dt>Editor</dt>
          <dd>{gazetteCredit(issue?.editor)}</dd>
        </div>
        <div>
          <dt>Correspondent</dt>
          <dd>{gazetteCredit(issue?.reporter)}</dd>
        </div>
      </dl>
    </header>
  );
}
