"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { pathMatches, TRAIN_SECTIONS } from "@/lib/nav";

/** Workout-app tabs across Work, Journal, Friday check-in, and Library. */
export function TrainNav() {
  const pathname = usePathname();
  return (
    <nav className="train-tabs" aria-label="Train">
      {TRAIN_SECTIONS.map((item) => {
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
