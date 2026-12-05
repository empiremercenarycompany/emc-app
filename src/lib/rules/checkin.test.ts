import { describe, expect, it } from "vitest";
import { currentWeekEnd, currentWeekStart, isFutureWeek } from "./dates";
import { checkinScore, complianceRatio, preInductionHp, workoutMark, workoutsForMark } from "./checkin";
import { deliverDiscord, formatCheckin, formatSaturdayTally, formatThursdayReminder } from "./discord";
import { cappedAward } from "./awards";

describe("weekly check-in", () => {
  it("scores 2, 1, or 0 and zeros a thin workout week", () => {
    expect(checkinScore({ workouts: 3, wis: true, int: true, cha: true })).toBe(2);
    expect(checkinScore({ workouts: 4, wis: true, int: true, cha: false })).toBe(1);
    expect(checkinScore({ workouts: 2, wis: true, int: true, cha: true })).toBe(1);
    expect(checkinScore({ workouts: 2, wis: false, int: true, cha: true })).toBe(0);
    expect(checkinScore({ workouts: 1, wis: true, int: true, cha: true })).toBe(0);
    expect(checkinScore({ workouts: 0, wis: true, int: true, cha: true })).toBe(0);
    expect(workoutMark(0)).toBe(0);
    expect(workoutMark(2)).toBe(1);
    expect(workoutMark(3)).toBe(2);
    expect(checkinScore({ workouts: workoutsForMark(2), wis: true, int: true, cha: true })).toBe(2);
    expect(checkinScore({ workouts: workoutsForMark(1), wis: true, int: true, cha: true })).toBe(1);
    expect(checkinScore({ workouts: workoutsForMark(0), wis: true, int: true, cha: true })).toBe(0);
    expect(currentWeekStart("2026-10-31")).toBe("2026-10-26");
    expect(currentWeekStart("2026-11-01")).toBe("2026-10-26");
    expect(currentWeekEnd("2026-11-04")).toBe("2026-11-08");
    expect(isFutureWeek("2026-11-09", "2026-11-04")).toBe(true);
    expect(isFutureWeek("2026-11-08", "2026-11-04")).toBe(false);
    expect(isFutureWeek("2026-11-04", "2026-11-04")).toBe(false);
    expect(isFutureWeek("2026-10-26", "2026-11-04")).toBe(false);
  });

  it("computes compliance from roster and weeks", () => {
    expect(complianceRatio(4, 2, 2)).toBe(0.5);
    expect(complianceRatio(0, 0, 3)).toBeNull();
  });
});

describe("pre-induction hit points", () => {
  it("uses 6 plus the Constitution modifier and the named bonuses", () => {
    expect(preInductionHp({ constitution: 10, species: "human", originWord: "Skilled" })).toBe(6);
    expect(preInductionHp({ constitution: 14, species: "human", originWord: "Skilled" })).toBe(8);
    expect(preInductionHp({ constitution: 8, species: "dwarf", originWord: "Tough" })).toBe(8);
    expect(preInductionHp({ constitution: 8, species: "human", originWord: "Hauler", originFeat: "Tough" })).toBe(7);
    expect(preInductionHp({ constitution: 8, species: "human", originWord: "Soldier", originFeat: "Savage Attacker", humanFeat: "Tough" })).toBe(7);
    expect(preInductionHp({ constitution: 8, species: "dwarf", originWord: "Hauler", originFeat: "Tough", humanFeat: "Tough" })).toBe(8);
  });

  it("adds Tough once and Dwarven Toughness on top of 6 plus the Constitution modifier", () => {
    expect(preInductionHp({ constitution: 8, species: "human", originWord: "Soldier" })).toBe(5);
    expect(preInductionHp({ constitution: 9, species: "human", originWord: "Soldier" })).toBe(5);
    expect(preInductionHp({ constitution: 12, species: "human", originWord: "Soldier" })).toBe(7);
    expect(preInductionHp({ constitution: 13, species: "human", originWord: "Soldier" })).toBe(7);
    expect(preInductionHp({ constitution: 15, species: "human", originWord: "Soldier" })).toBe(8);
    expect(preInductionHp({ constitution: 10, species: "human", originWord: "Walled-Farm Hand", originFeat: "Tough" })).toBe(8);
    expect(preInductionHp({ constitution: 10, species: "human", originWord: "Hauler", originFeat: "Tough" })).toBe(8);
    expect(preInductionHp({ constitution: 10, species: "human", originWord: "Soldier", originFeat: "Savage Attacker", humanFeat: "Tough" })).toBe(8);
    expect(preInductionHp({ constitution: 10, species: "human", originWord: "Hauler", originFeat: "Tough", humanFeat: "Tough" })).toBe(8);
    expect(preInductionHp({ constitution: 10, species: "dwarf", originWord: "Soldier" })).toBe(7);
    expect(preInductionHp({ constitution: 10, species: "dwarf", originWord: "Hauler", originFeat: "Tough" })).toBe(9);
    expect(preInductionHp({ constitution: 8, species: "Dwarf", originWord: "Soldier", humanFeat: "tough" })).toBe(8);
    expect(preInductionHp({ constitution: 10, species: "human", originWord: "Soldier", originFeat: "Hard to Drop" })).toBe(6);
  });
});

describe("discord formatters", () => {
  it("formats the three messages and does not send while disabled", () => {
    expect(formatCheckin({ name: "Mara", squad: "RBM", week: "2026-10-26", score: 2 })).toContain("Mara");
    expect(formatThursdayReminder({ week: "2026-10-26" })).toContain("Friday");
    expect(formatSaturdayTally({ squad: "CCC", earned: 3, possible: 4 })).toContain("CCC");
    expect(deliverDiscord(false)).toEqual({ sent: false, reason: "disabled" });
    expect(deliverDiscord(true).sent).toBe(false);
  });
});

describe("weekly attribute cap", () => {
  it("caps a week at 4 and a pool at 2, and leaves attendance outside the cap", () => {
    const base = { unit: 1, awardedTotal: 0, weeklyCap: 4, poolCap: 2, budget: 27 };
    expect(cappedAward({ ...base, weekEarned: 0, poolEarned: 0, exemptFromCaps: false })).toBe(1);
    expect(cappedAward({ ...base, weekEarned: 2, poolEarned: 2, exemptFromCaps: false })).toBe(0);
    expect(cappedAward({ ...base, weekEarned: 4, poolEarned: 0, exemptFromCaps: false })).toBe(0);
    expect(cappedAward({ ...base, weekEarned: 4, poolEarned: 2, exemptFromCaps: true, unit: 2 })).toBe(2);
    expect(cappedAward({ ...base, weekEarned: 0, poolEarned: 0, awardedTotal: 26, exemptFromCaps: true, unit: 2 })).toBe(1);
  });
});
