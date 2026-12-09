import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { isLocalHost } from "@/lib/dev-login";
import { MusterPreview } from "./preview";

export default async function MusterPreviewPage() {
  const host = (await headers()).get("host");
  if (!isLocalHost(host)) notFound();
  return <MusterPreview />;
}
