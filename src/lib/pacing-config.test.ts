import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ATTENDANCE_GROWTH,
  AWARD_WINDOW_DAYS,
  CATCHUP_BONUS,
  CHECKIN_COMPLETION_GROWTH,
  COHORT_START,
  DEDICATION_DATE,
  DEDICATION_LOG_BY,
  GROWTH_LAUNCH_DATE,
  allowanceFor,
  paceTarget,
  weeklyCapNotice,
  CATCHUP_PER_POOL_CAP,
  CATCHUP_WEEKLY_CAP,
  PER_POOL_WEEKLY_CAP,
  WEEKLY_CAP,
} from "./pacing-config";
import { cappedAward } from "./rules/awards";

describe("pace line", () => {
  it("uses the floor and starts catch-up at week 8", () => {
    expect(paceTarget(7)).toBe(11);
    expect(paceTarget(8)).toBe(13);
    expect(paceTarget(9)).toBe(15);
    expect(paceTarget(16)).toBe(27);

    expect(allowanceFor(7, 0)).toMatchObject({ behind: false, weeklyCap: WEEKLY_CAP, poolCap: PER_POOL_WEEKLY_CAP });
    expect(allowanceFor(7, 11)).toMatchObject({ behind: false, weeklyCap: WEEKLY_CAP });

    expect(allowanceFor(8, 12).behind).toBe(true);
    expect(allowanceFor(8, 12)).toMatchObject({ weeklyCap: CATCHUP_WEEKLY_CAP, poolCap: CATCHUP_PER_POOL_CAP });
    expect(allowanceFor(8, 13)).toMatchObject({ behind: false, weeklyCap: WEEKLY_CAP, poolCap: PER_POOL_WEEKLY_CAP });

    expect(allowanceFor(16, 26).behind).toBe(true);
    expect(allowanceFor(16, 27).behind).toBe(false);
    expect(allowanceFor(null, 0).behind).toBe(false);
  });

  it("matches the launch migration", () => {
    const sql = readFileSync(
      path.resolve(__dirname, "../../supabase/migrations/20261210100000_launch_gate_and_cohort.sql"),
      "utf8",
    );
    expect(sql).toContain("weekly_point_cap = 4");
    expect(sql).toContain("pool_point_cap = 2");
    expect(sql).toContain("attendance_points = 2");
    expect(sql).toContain("backfill_days = 21");
    expect(sql).toContain("goal_backfill_days = 21");
    expect(sql).toContain("catchup_bonus = 1");
    expect(sql).toContain("checkin_completion_growth = 0");
    expect(sql).toContain("growth_launch_date = date '2027-01-01'");
    expect(sql).toContain("dedication_date = date '2027-01-01'");
    expect(sql).toContain("dedication_log_by = date '2027-01-03'");
    expect(sql).toContain("date '2027-01-02'");
    expect(WEEKLY_CAP).toBe(4);
    expect(PER_POOL_WEEKLY_CAP).toBe(2);
    expect(ATTENDANCE_GROWTH).toBe(2);
    expect(AWARD_WINDOW_DAYS).toBe(21);
    expect(CATCHUP_BONUS).toBe(1);
    expect(CATCHUP_WEEKLY_CAP).toBe(5);
    expect(CATCHUP_PER_POOL_CAP).toBe(3);
    expect(CHECKIN_COMPLETION_GROWTH).toBe(0);
    expect(GROWTH_LAUNCH_DATE).toBe("2027-01-01");
    expect(DEDICATION_DATE).toBe("2027-01-01");
    expect(DEDICATION_LOG_BY).toBe("2027-01-03");
    expect(COHORT_START).toBe("2027-01-02");
  });

  it("hides the weekly Growth numbers from a signed-out visitor", () => {
    expect(weeklyCapNotice(false)).toBeNull();
    expect(weeklyCapNotice(true)).toBe(
      "Each week, 4 can count, and 2 from one kind of work. From week 8, someone behind pace can count 5, and 3 from one kind. A session you attend counts as 2 outside that.",
    );
    const line = weeklyCapNotice(true) ?? "";
    expect(line).toContain(String(WEEKLY_CAP));
    expect(line).toContain(String(PER_POOL_WEEKLY_CAP));
    expect(line).toContain(String(CATCHUP_WEEKLY_CAP));
    expect(line).toContain(String(CATCHUP_PER_POOL_CAP));
    expect(line).toContain(String(ATTENDANCE_GROWTH));
    expect(line).not.toMatch(/\bpoints?\b/i);
    expect(line).not.toContain("\u2014");
    const schedule = readFileSync(path.resolve(__dirname, "../app/schedule/page.tsx"), "utf8");
    expect(schedule).toContain("weeklyCapNotice(Boolean(viewer.userId))");
    expect(schedule).toContain("{capNotice ? <p>{capNotice}</p> : null}");
    expect(schedule).not.toContain("{WEEKLY_CAP}");
    expect(schedule).not.toContain("SESSION_FREE_POINTS");
    expect(allowanceFor(8, 12)).toMatchObject({ weeklyCap: CATCHUP_WEEKLY_CAP, poolCap: CATCHUP_PER_POOL_CAP });
  });

  it("caps a new award and leaves an attendance grant outside the week", () => {
    const onPace = allowanceFor(7, 0);
    expect(
      cappedAward({
        unit: 1,
        weekEarned: 1,
        poolEarned: onPace.poolCap,
        awardedTotal: 10,
        weeklyCap: onPace.weeklyCap,
        poolCap: onPace.poolCap,
        budget: 27,
        exemptFromCaps: false,
      }),
    ).toBe(0);
    expect(
      cappedAward({
        unit: 1,
        weekEarned: onPace.weeklyCap,
        poolEarned: 0,
        awardedTotal: 10,
        weeklyCap: onPace.weeklyCap,
        poolCap: onPace.poolCap,
        budget: 27,
        exemptFromCaps: false,
      }),
    ).toBe(0);
    const behind = allowanceFor(8, 12);
    expect(
      cappedAward({
        unit: 1,
        weekEarned: 2,
        poolEarned: 1,
        awardedTotal: 12,
        weeklyCap: behind.weeklyCap,
        poolCap: behind.poolCap,
        budget: 27,
        exemptFromCaps: false,
      }),
    ).toBe(1);
    expect(
      cappedAward({
        unit: 1,
        weekEarned: 2,
        poolEarned: 0,
        awardedTotal: 26,
        weeklyCap: behind.weeklyCap,
        poolCap: behind.poolCap,
        budget: 27,
        exemptFromCaps: true,
      }),
    ).toBe(1);
  });
});
