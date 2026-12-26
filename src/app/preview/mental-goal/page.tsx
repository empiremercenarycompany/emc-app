import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { Page } from "@/components/ui";
import { isLocalHost } from "@/lib/dev-login";
import { MentalGoalPreview } from "./preview";

export default async function MentalGoalCheckPage() {
  const host = (await headers()).get("host");
  if (!isLocalHost(host)) notFound();
  return (
    <Page title="Goals" lede="A mental goal grows Intelligence through skill and study, or Wisdom through mindfulness.">
      <MentalGoalPreview />
    </Page>
  );
}
