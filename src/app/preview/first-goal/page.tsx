import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { FirstGoalPreview } from "./preview";
import { isLocalHost } from "@/lib/dev-login";

export default async function FirstGoalPreviewPage() {
  const host = (await headers()).get("host");
  if (!isLocalHost(host)) notFound();
  return <FirstGoalPreview />;
}
