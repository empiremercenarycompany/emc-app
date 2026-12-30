import { describe, expect, it } from "vitest";
import { automaticProgressCopy, filterMissionsForSquad, manualProgressBlocked, missionVisibleToSquad } from "./missions";

describe("missions squad filter", () => {
  it("shows company missions and the player's own squad, and hides other squads", () => {
    expect(missionVisibleToSquad({ staff: false, missionSquadId: null, playerSquadId: "a" })).toBe(true);
    expect(missionVisibleToSquad({ staff: false, missionSquadId: "a", playerSquadId: "a" })).toBe(true);
    expect(missionVisibleToSquad({ staff: false, missionSquadId: "b", playerSquadId: "a" })).toBe(false);
    expect(missionVisibleToSquad({ staff: true, missionSquadId: "b", playerSquadId: "a" })).toBe(true);
    expect(
      filterMissionsForSquad(
        [
          { id: "1", squad_id: null },
          { id: "2", squad_id: "a" },
          { id: "3", squad_id: "b" },
        ],
        { staff: false, playerSquadId: "a" },
      ).map((row) => row.id),
    ).toEqual(["1", "2"]);
  });

  it("blocks a manual add until the player confirms it is not already counted", () => {
    expect(manualProgressBlocked(null)).toMatch(/Train/);
    expect(manualProgressBlocked("yes")).toBeNull();
  });

  it("explains automatic credit for each mapped source", () => {
    expect(automaticProgressCopy("workout_logs")).toMatch(/workouts/);
    expect(automaticProgressCopy("goal_logs")).toMatch(/goal/);
    expect(automaticProgressCopy("weekly_checkins")).toMatch(/check-ins/);
    expect(automaticProgressCopy(null)).toBeNull();
  });
});
