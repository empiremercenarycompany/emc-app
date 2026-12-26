import Link from "next/link";
import { notFound } from "next/navigation";
import { GazetteArchive, GazetteIssueReader } from "@/components/gazette/reader";
import { WorldNav } from "@/components/world-nav";
import { Page } from "@/components/ui";
import { resolveGazetteBanner } from "@/lib/gazette/banner";
import { getGazetteArchive, getGazetteIssue } from "@/lib/gazette/issues";

export default async function GazetteIssuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const issue = getGazetteIssue(slug);
  if (!issue) notFound();
  return (
    <Page inWorld leading={<WorldNav />}>
      <GazetteIssueReader issue={issue} bannerSrc={resolveGazetteBanner(issue)} />
      <p className="span-all">
        <Link href="/gazette">Back to the Gazette</Link>
      </p>
      <GazetteArchive issues={getGazetteArchive()} />
    </Page>
  );
}
