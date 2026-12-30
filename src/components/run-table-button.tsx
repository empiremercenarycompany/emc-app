"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { roleMayOpen } from "@/lib/access";
import type { AppRole } from "@/lib/types";

/** Prominent entry to the live dashboard. Hidden on sign-in and on the dashboard itself. */
export function RunTableButton({ role }: { role: AppRole | null }) {
  const pathname = usePathname();
  if (!roleMayOpen(role, "/dm/live")) return null;
  if (pathname === "/sign-in" || pathname === "/dm/live" || pathname.startsWith("/dm/live/")) return null;
  return (
    <p className="run-table-bar">
      <Link className="button primary" href="/dm/live">
        Run a table
      </Link>
    </p>
  );
}
