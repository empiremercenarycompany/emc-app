import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { WANDERLUST_COPY } from "@/lib/wanderlust/copy";
import { wanderlustMvpEnabled } from "@/lib/wanderlust/flag";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Wanderlust" },
  description: "Placeholder. A draft schedule of tables.",
  applicationName: "Wanderlust",
  robots: { index: false, follow: false },
};

export default async function WanderlustLayout({ children }: { children: React.ReactNode }) {
  await cookies();
  if (!wanderlustMvpEnabled()) notFound();
  return (
    <>
      <header className="page-pad px-4 pt-4">
        <p className="text-mute">{WANDERLUST_COPY.placeholder}</p>
        <p className="text-2xl">{WANDERLUST_COPY.product}</p>
        <nav className="mt-3 flex gap-3">
          <Link className="button" href="/wanderlust">
            {WANDERLUST_COPY.scheduleLink}
          </Link>
          <Link className="button" href="/wanderlust/sign-ups">
            {WANDERLUST_COPY.signupsLink}
          </Link>
          <Link className="button" href="/wanderlust/lore">
            {WANDERLUST_COPY.loreLink}
          </Link>
          <Link className="button secondary" href="/wanderlust/dm">
            {WANDERLUST_COPY.dmLink}
          </Link>
        </nav>
      </header>
      {children}
    </>
  );
}
