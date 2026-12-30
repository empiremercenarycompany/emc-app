import { describe, expect, it } from "vitest";
import { downtimeAvailable, downtimeDc, downtimeSucceeds, LOCKED_DOWNTIME_TIERS } from "./downtime";

describe("downtime stakes", () => {
  it("lowers the DC by 5 for each extra stake and auto-succeeds at 5", () => {
    expect(downtimeDc(1)).toBe(20);
    expect(downtimeDc(2)).toBe(15);
    expect(downtimeDc(4)).toBe(5);
    expect(downtimeDc(5)).toBeNull();
    expect(downtimeSucceeds(1, 19)).toBe(false);
    expect(downtimeSucceeds(2, 15)).toBe(true);
    expect(downtimeSucceeds(5, 1)).toBe(true);
  });

  it("keeps only the locked tiers", () => {
    expect(LOCKED_DOWNTIME_TIERS.map((tier) => tier.successesRequired)).toEqual([4, 6, 8, 8, 8]);
  });

  it("reserves pending stakes", () => {
    expect(downtimeAvailable(4, 2)).toBe(2);
  });
});
