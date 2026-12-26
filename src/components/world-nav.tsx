"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { pathMatches, WORLD_SECTIONS } from "@/lib/nav";

/** Sub-tabs for Bleakspire, The Sirath, and the Gazette. */
export function WorldNav() {
  const pathname = usePathname();
  return (
    <nav className="train-tabs world-tabs" aria-label="World">
      {WORLD_SECTIONS.map((item) => {
        const current =
          item.href === "/world"
            ? pathname === "/world" || pathname.startsWith("/world/") || pathMatches(pathname, "/documents")
            : pathMatches(pathname, item.href);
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
