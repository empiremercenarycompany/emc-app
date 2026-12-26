import { GazetteHome } from "@/components/gazette/reader";
import { WorldNav } from "@/components/world-nav";
import { Page } from "@/components/ui";
import { resolveGazetteBanner } from "@/lib/gazette/banner";
import { getGazetteArchive, getLatestPublishedIssue, getUpcomingIssue } from "@/lib/gazette/issues";

export default function GazettePage() {
  const latest = getLatestPublishedIssue();
  const upcoming = getUpcomingIssue();
  const featured = latest ?? upcoming;
  return (
    <Page inWorld leading={<WorldNav />}>
      <GazetteHome
        latest={latest}
        upcoming={upcoming}
        archive={getGazetteArchive()}
        bannerSrc={resolveGazetteBanner(featured)}
      />
    </Page>
  );
}
