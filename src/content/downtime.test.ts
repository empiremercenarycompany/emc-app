import { describe, expect, it } from "vitest";
import { downtimeConfirmSpend, downtimeRulesCopy, downtimeWeekCapReached } from "./downtime";

describe("downtime copy", () => {
  it("uses config numbers and does not say qualifying", () => {
    const copy = downtimeRulesCopy({ perSession: 1, perLog: 1, logWeekCap: 2, minTry: 2 });
    const text = [...copy.earn, ...copy.how, copy.intro].join(" ");
    expect(text).toContain("1 downtime point for each session");
    expect(text).toContain("Intelligence, Wisdom, or Charisma");
    expect(text).toContain("five checks");
    expect(text).not.toMatch(/qualifying/i);
    expect(copy.learn.map((row) => row.successes)).toEqual([4, 6, 8, 8, 8]);
    expect(copy.guaranteed.map((row) => row.total)).toEqual([20, 30, 40, 40, 40]);
    expect(copy.spendRows.map((row) => row.spend)).toEqual([2, 3, 4, 5]);
    expect(copy.before).not.toMatch(/1-downtime-point|DC 20|You need 20/);
  });

  it("tells the player the DM records the roll", () => {
    expect(downtimeConfirmSpend(3)).toContain("Your DM will record the roll.");
    expect(downtimeConfirmSpend(3)).toContain("10 or higher");
    expect(downtimeWeekCapReached(2)).toBe("You've earned both downtime points from goals this week.");
  });
});
