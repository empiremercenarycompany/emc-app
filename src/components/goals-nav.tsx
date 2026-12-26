"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GOALS_SECTIONS, pathMatches } from "@/lib/nav";

/** Sub-tabs for personal goals and the Missions board. */
export function GoalsNav() {
  const pathname = usePathname();
  return (
    <nav className="train-tabs goals-tabs" aria-label="Goals">
      {GOALS_SECTIONS.map((item) => {
        const current = pathMatches(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch
            aria-current={current ? "page" : undefined}
            className={current ? "is-on" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
