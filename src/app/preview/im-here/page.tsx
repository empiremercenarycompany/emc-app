import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Page } from "@/components/ui";
import { isLocalHost } from "@/lib/dev-login";

const SESSION = "2027-01-09";

export default async function ImHerePreviewPage({
  searchParams,
}: {
  searchParams?: Promise<{ day?: string }>;
}) {
  const host = (await headers()).get("host");
  if (!isLocalHost(host)) notFound();
  const params = searchParams ? await searchParams : {};
  const day = params.day ?? SESSION;
  return (
    <Page title="Missions">
      <p>Saturday table</p>
      {day === SESSION ? (
        <form>
          <p>Tap when you sit down. Your coach confirms.</p>
          <button type="button">I&apos;m here</button>
        </form>
      ) : (
        <p>The button shows on the session day.</p>
      )}
    </Page>
  );
}
