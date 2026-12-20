import type { ReactNode } from "react";
import { CompanyBadge, LogoSlot } from "@/components/logo-slot";
import { growthLogLine } from "@/lib/rules/growth-line";
import type { Impact } from "@/lib/types";

export { LogoSlot };

export function Page({
  title,
  lede,
  badge = false,
  hero = false,
  mark = false,
  inWorld = false,
  leading,
  tour,
  children,
}: {
  title?: string;
  lede?: string;
  /** Larger mark on sign-in and About. The title under it is live type. */
  badge?: boolean;
  /** Centered hero band. Body under it stays left aligned. */
  hero?: boolean;
  /** The app header already carries the mark. Sign-in and About pass a badge instead. */
  mark?: boolean;
  /** Ledger and other in-world pages use EB Garamond for their titles. */
  inWorld?: boolean;
  leading?: ReactNode;
  /** Spotlight anchor for the hall tour. Not shown as text. */
  tour?: string;
  children: ReactNode;
}) {
  return (
    <main id="main" className={`page-pad page-wrap px-4 pt-4${inWorld ? " in-world" : ""}`}>
      {leading}
      {badge ? <CompanyBadge /> : mark ? <LogoSlot /> : null}
      {hero ? (
        <header className="hero-band">
          {lede ? <p className="eyebrow hero-kicker">{lede}</p> : null}
          {title ? <h1 data-tour={tour}>{title}</h1> : null}
        </header>
      ) : (
        <>
          {title ? (
            <h1 className="mt-4 text-4xl" data-tour={tour}>
              {title}
            </h1>
          ) : null}
          {lede ? <p className="mt-2 text-left">{lede}</p> : null}
        </>
      )}
      <div className="page-grid mt-4">{children}</div>
    </main>
  );
}

export function Panel({
  title,
  children,
  paper = false,
  wide = false,
}: {
  title?: string;
  children: ReactNode;
  paper?: boolean;
  wide?: boolean;
}) {
  return (
    <section className={`${paper ? "paper" : "card"} ${wide ? "span-all" : ""}`}>
      {title ? <h2 className="mb-3">{title}</h2> : null}
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="notice">{children}</p>;
}

export function ImpactCard({ impact }: { impact: Impact }) {
  const delta = impact.points_delta ?? 0;
  let headline = "Saved.";
  if (impact.replayed) headline = "This log was already saved.";
  else if (impact.growth_outcome || impact.status === "pending" || impact.status === "awarded" || impact.status === "none") {
    headline = growthLogLine({
      outcome: impact.growth_outcome,
      delta,
      pool: impact.pool,
      status: impact.status,
    });
  }

  return (
    <div className="border border-steel bg-iron p-3" data-testid="impact">
      <p className="font-bold">{headline}</p>
      {impact.welcome_back ? <p>Welcome back. Good to see you.</p> : null}
      {impact.unspent_after ? (
        <p className="text-mute">
          Growth ready · Workouts {impact.unspent_after.physical} · Nutrition and sleep{" "}
          {impact.unspent_after.constitution} · Mental {impact.unspent_after.mental}
          {impact.unspent_after.social != null ? ` · Social ${impact.unspent_after.social}` : ""}
          {impact.unspent_after.free != null ? ` · Attendance ${impact.unspent_after.free}` : ""}
        </p>
      ) : null}
      {impact.objective_progress?.current_value != null ? (
        <p className="text-mute">
          Objective {impact.objective_progress.current_value}
          {impact.objective_progress.target_value != null ? ` / ${impact.objective_progress.target_value}` : ""}
        </p>
      ) : null}
      {impact.goal_note ? <p>{impact.goal_note}</p> : null}
    </div>
  );
}
