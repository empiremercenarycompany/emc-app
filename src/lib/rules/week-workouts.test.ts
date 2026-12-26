import { describe, expect, it } from "vitest";
import {
  checkinWorkoutLine,
  isCardioWorkout,
  loggedCheckinMark,
  logsInCompanyWeek,
  shouldMarkCardioGoal,
  weekWorkoutCount,
  workoutCountLine,
  workoutGoalNote,
} from "./week-workouts";

const LOGS = [
  { date: "2027-01-04", exercise: "Carry", type: "strength" },
  { date: "2027-01-06", exercise: "Walk", type: "cardio" },
  { date: "2027-01-11", exercise: "Next week", type: "strength" },
];

describe("week workouts", () => {
  it("counts only the company week that contains today", () => {
    expect(weekWorkoutCount(LOGS, "2027-01-08")).toBe(2);
    expect(logsInCompanyWeek(LOGS, "2027-01-08").map((log) => log.exercise)).toEqual(["Carry", "Walk"]);
    expect(weekWorkoutCount(LOGS, "2027-01-11")).toBe(1);
  });

  it("maps a logged count onto the Friday check-in card", () => {
    expect(loggedCheckinMark(0)).toBe(0);
    expect(loggedCheckinMark(1)).toBe(0);
    expect(loggedCheckinMark(2)).toBe(1);
    expect(loggedCheckinMark(3)).toBe(2);
    expect(loggedCheckinMark(5)).toBe(2);
  });

  it("treats cardio and Constitution work as the cardio goal", () => {
    expect(isCardioWorkout({ type: "cardio" })).toBe(true);
    expect(isCardioWorkout({ type: "conditioning" })).toBe(true);
    expect(isCardioWorkout({ bankPool: "constitution" })).toBe(true);
    expect(isCardioWorkout({ attribute: "con" })).toBe(true);
    expect(isCardioWorkout({ type: "strength", bankPool: "physical" })).toBe(false);
    expect(shouldMarkCardioGoal({ constitutionGoalId: "cardio", cardio: true })).toBe(true);
    expect(shouldMarkCardioGoal({ constitutionGoalId: "sleep", cardio: true })).toBe(false);
    expect(shouldMarkCardioGoal({ constitutionGoalId: "cardio", cardio: false })).toBe(false);
  });

  it("writes player lines without calling Growth points", () => {
    expect(workoutCountLine(0)).toBe("No workouts logged this week yet.");
    expect(workoutCountLine(1)).toBe("1 workout logged this week.");
    expect(checkinWorkoutLine(2)).toContain("This Friday check-in uses that same weekly count.");
    expect(checkinWorkoutLine(2)).toContain("You do not enter the workouts again.");
    expect(checkinWorkoutLine(0)).toContain("you do not enter the workouts twice");
    expect(workoutGoalNote({ count: 2, cardioMarked: true })).toContain("Do the cardio is logged for this week.");
    expect(workoutGoalNote({ count: 1, cardioMarked: false })).not.toMatch(/points/i);
  });
});
