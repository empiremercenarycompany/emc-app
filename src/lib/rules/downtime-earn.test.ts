import { describe, expect, it } from "vitest";
import { downtimeFromAttendance, downtimeFromLogs, mondayOfCompanyDate } from "./downtime-earn";

const config = { perSession: 1, perLog: 1, logWeekCap: 2 };

describe("downtime earn", () => {
  it("uses the Monday week and ignores dates before 2027", () => {
    expect(mondayOfCompanyDate("2027-01-03")).toBe("2026-12-28");
    expect(mondayOfCompanyDate("2027-01-04")).toBe("2027-01-04");
    expect(
      downtimeFromLogs(
        [
          { id: "a", date: "2026-12-31", category: "wisdom" },
          { id: "b", date: "2027-01-04", category: "wisdom", checksComplete: true },
        ],
        config,
      ),
    ).toBe(1);
  });

  it("caps mental and social logs together and skips constitution", () => {
    expect(
      downtimeFromLogs(
        [
          { id: "1", date: "2027-01-05", category: "intelligence", checksComplete: true },
          { id: "2", date: "2027-01-06", category: "charisma" },
          { id: "3", date: "2027-01-07", category: "wisdom", checksComplete: true },
          { id: "5", date: "2027-01-07", category: "wisdom", checksComplete: false },
          { id: "4", date: "2027-01-07", category: "constitution" },
        ],
        config,
      ),
    ).toBe(2);
  });

  it("awards each attended session on or after the start date", () => {
    expect(
      downtimeFromAttendance(
        [
          { id: "s1", date: "2026-12-20" },
          { id: "s2", date: "2027-01-02" },
          { id: "s3", date: "2027-01-09" },
        ],
        config,
      ),
    ).toBe(2);
  });
});
