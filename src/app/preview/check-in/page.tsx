import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { CheckInForm } from "@/components/check-in-form";
import { Page } from "@/components/ui";
import { CHECKIN_TITLE, CHECKIN_WEEKDAY_LEDE } from "@/lib/rules/checkin-week";
import { isLocalHost } from "@/lib/dev-login";

export default async function CheckInPreviewPage({
  searchParams,
}: {
  searchParams?: Promise<{ day?: string; logged?: string }>;
}) {
  const host = (await headers()).get("host");
  if (!isLocalHost(host)) notFound();
  const params = searchParams ? await searchParams : {};
  const day = params.day ?? "2027-01-04";
  const logged = params.logged != null && params.logged !== "" ? Number(params.logged) : undefined;
  return (
    <Page title={CHECKIN_TITLE} lede={CHECKIN_WEEKDAY_LEDE}>
      <CheckInForm
        today={day}
        goals={[{ category: "intelligence", title: "Read 20 minutes on 4 days" }]}
        loggedWorkouts={Number.isFinite(logged) ? logged : undefined}
      />
    </Page>
  );
}
