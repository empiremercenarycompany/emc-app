import { describe, expect, it } from "vitest";
import { bankPoolForWorkout } from "./activity";

describe("workout bank pool", () => {
  it("sends cardio, conditioning, and a bad-day minimum to Constitution", () => {
    expect(bankPoolForWorkout({ type: "cardio" })).toBe("constitution");
    expect(bankPoolForWorkout({ type: "conditioning" })).toBe("constitution");
    expect(bankPoolForWorkout({ type: "conditioning", badDay: true })).toBe("constitution");
    expect(bankPoolForWorkout({ bankPool: "constitution", type: "strength" })).toBe("constitution");
    expect(bankPoolForWorkout({ type: "strength" })).toBe("physical");
    expect(bankPoolForWorkout({ type: "mobility", bankPool: "physical" })).toBe("physical");
  });
});
